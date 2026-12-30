/**
 * A number field with the app's own number pad, which can also do sums. `AmountSheet` is the same pad as a popup, for
 * the one amount an entry is about.
 * The pad is part of the form: it opens under the field and covers nothing. Fields that share a line go in one
 * `PadRow`, so the pad takes the full width under that line.
 */
import { Check, Delete } from "./icons";
import { createContext, use, useEffect, useEffectEvent, useId, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Keyboard, Pressable, StyleSheet, Text, useWindowDimensions, View, type GestureResponderEvent } from "react-native";
import { BACK, cursorNear, isSum, pressAt, readable, shownAt, toPad, total, widthOf } from "@/lib/numpad";
import { radius, space, useColors } from "@/theme";
import { AroundContext, Button, FieldInside, Sheet, Txt, useFieldBox } from "./ui";

interface FieldProps {
  label?: string;
  /** For screen readers, when there is no label. */
  name?: string;
  value: string;
  onChangeText: (value: string) => void;
  /** Open the pad straight away. */
  autoFocus?: boolean;
  /** May be below 0. */
  signed?: boolean;
  big?: boolean;
}
interface Open {
  id: string;
  text: string;
  /** How many characters are before the cursor. */
  at: number;
  signed?: boolean;
  onChangeText: (value: string) => void;
}
const PadContext = createContext<{ open: Open | null; setOpen: (o: Open | null) => void; alone?: boolean } | null>(null);

// One pad at a time in the whole app, and never together with the phone's keyboard.
let closeCurrent: (() => void) | null = null;

export function PadRow({ children, alone, onDone }: { children: ReactNode; /** One field with the full width. */ alone?: boolean; /** In a popup, which the pad fills and closes. */ onDone?: () => void }) {
  const [open, setState] = useState<Open | null>(null);
  const [close] = useState(() => () => setState(null));
  const setOpen = (o: Open | null) => {
    if (o) {
      if (closeCurrent !== close) closeCurrent?.();
      closeCurrent = close;
      Keyboard.dismiss();
    }
    setState(o);
  };
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidShow", close);
    return () => {
      sub.remove();
      if (closeCurrent === close) closeCurrent = null;
    };
  }, [close]);
  const key = (k: string) => {
    if (!open) return;
    const { text, at } = k === "" ? { text: "", at: 0 } : pressAt(open.text, open.at, k, open.signed);
    setState({ ...open, text, at });
    const result = total(text);
    open.onChangeText(result === null ? "" : String(result));
  };
  return (
    <PadContext value={{ open, setOpen, alone }}>
      <View style={{ gap: space.sm }}>
        {children}
        {onDone ? <BigPad onKey={key} onDone={onDone} /> : open ? <Pad key={open.id} text={open.text} showResult={!alone} onKey={key} onDone={close} /> : null}
      </View>
    </PadContext>
  );
}

export function AmountField(props: FieldProps) {
  const row = use(PadContext);
  return row ? <Box {...props} /> : <PadRow alone><Box {...props} /></PadRow>;
}

/** The amount of an entry: a big number that opens `AmountSheet`. */
export function AmountButton({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  const { box } = useFieldBox();
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value || "empty"}`}
      onPress={() => { Keyboard.dismiss(); onPress(); }}
      style={({ pressed }) => box(false, pressed)}
    >
      <FieldInside label={label}>
        <Text numberOfLines={1} adjustsFontSizeToFit style={[s.bigText, { color: value ? c.foreground : c.mutedText }]}>{readable(toPad(value)) || "0"}</Text>
      </FieldInside>
    </Pressable>
  );
}

/** Slides up with the number, `children` (such as the accounts) and a large pad. What is typed is kept however it closes. */
export function AmountSheet({ open, onClose, label, value, onChangeText, children }: { open: boolean; onClose: () => void; label: string; value: string; onChangeText: (value: string) => void; children?: ReactNode }) {
  return (
    <Sheet open={open} onClose={onClose} title="Enter amount">
      <PadRow alone onDone={onClose}>
        <Box label={label} value={value} onChangeText={onChangeText} autoFocus big />
        {children}
      </PadRow>
    </Sheet>
  );
}

function Box({ label, name, value, onChangeText, autoFocus, signed, big }: FieldProps) {
  const { box, edge } = useFieldBox();
  const c = useColors();
  const id = useId();
  const { open, setOpen, alone } = use(PadContext)!;
  const on = open?.id === id;
  const text = on ? open.text : toPad(value);
  const shown = readable(text);
  const cut = on ? shownAt(text, open.at) : 0;
  const { fontScale } = useWindowDimensions();
  const boxWidth = useRef(0);
  const lineWidth = useRef(0);
  const latest = useRef(onChangeText); // always the newest one, also while the pad stays open
  useEffect(() => { latest.current = onChangeText; });
  const start = (at = text.length) => setOpen({ id, text, at, signed, onChangeText: (v) => latest.current(v) });
  /** Puts the cursor where the finger was. A screen reader has no such place: then it goes to the end. */
  const tap = (e: GestureResponderEvent) => {
    const at = e.nativeEvent as { locationX?: number; offsetX?: number }; // offsetX: the browser preview
    const x = at.locationX ?? at.offsetX ?? 0;
    if (!text || !(x > 0)) return start();
    const digits = widthOf(text) + (on ? CARET : 0);
    // Only a phone can say how wide the line is; elsewhere it is worked out.
    const width = lineWidth.current || Math.min(digits * (big ? 32 : 16) * fontScale * 0.56, boxWidth.current || Infinity);
    let place = ((x - edge) / width) * digits;
    if (on && place > widthOf(text.slice(0, open.at))) place -= CARET;
    start(cursorNear(text, place));
  };
  const first = useEffectEvent(() => { if (autoFocus) start(); });
  useEffect(() => first(), []);
  return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: on }}
        accessibilityLabel={`${label ?? name ?? "Amount"}: ${value || "empty"}`}
        onPress={tap}
        style={[box(on), { flexShrink: 1 }]}
      >
        {/* Touches go to the box, so the place of a tap is always counted from its left side. */}
        <View pointerEvents="none" style={s.inside}>
          <FieldInside label={label} on={on} right={on && alone ? <Result text={open.text} /> : null}>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit={big}
            onLayout={(e) => { boxWidth.current = e.nativeEvent.layout.width; }}
            onTextLayout={(e) => { lineWidth.current = e.nativeEvent.lines[0]?.width ?? 0; }}
            style={[big ? s.bigText : s.text, { color: shown ? c.foreground : c.mutedText }]}
          >
            {shown.slice(0, cut)}{on ? <Caret key={`${text} ${open.at}`} /> : null}{shown ? shown.slice(cut) : "0"}
          </Text>
          </FieldInside>
        </View>
      </Pressable>
  );
}

/** The cursor: part of the text, so it shrinks along with a long sum. A new key starts it visible. */
function Caret() {
  const { behind } = useFieldBox();
  const c = useColors();
  const [seen, setSeen] = useState(true);
  useEffect(() => {
    const timer = setInterval(() => setSeen((v) => !v), 530);
    return () => clearInterval(timer);
  }, []);
  // Hidden in the color of the field, never "transparent": Android reads that as "no color" and takes the number's.
  return <Text style={{ fontWeight: "400", color: seen ? c.primary : behind }}>|</Text>;
}
/** How wide the cursor is next to a digit. */
const CARET = 0.45;

const ROWS = [["7", "8", "9", "÷"], ["4", "5", "6", "×"], ["1", "2", "3", "−"], [".", "0", "00", "+"]];
const BIG_ROWS = [...ROWS.slice(0, 3), [".", "0", BACK, "+"]];
const NAMES: Record<string, string> = { "÷": "divided by", "×": "times", "−": "minus", "+": "plus", ".": "point", "00": "double zero" };

/** What the sum comes to so far. It sits where it never moves the keys. */
function Result({ text }: { text: string }) {
  if (!isSum(text)) return null;
  const result = total(text);
  return <Txt bold lines={1} color={result === null ? "destructive" : "primary"}>{result === null ? "Can't divide by 0" : `= ${readable(toPad(String(result)))}`}</Txt>;
}

function Pad({ text, showResult, onKey, onDone }: { text: string; showResult: boolean; onKey: (k: string) => void; onDone: () => void }) {
  const c = useColors();
  const around = use(AroundContext);
  const box = useRef<ComponentRef<typeof View>>(null);
  // Typing can make the form above grow, which would push the pad out of sight.
  const stay = useEffectEvent(() => around?.reveal(box.current));
  useEffect(() => { stay(); }, [text]);
  const key = (k: string, label: string, colors: [string, string], content: ReactNode, tall = false) => (
    <Pressable
      key={k}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => (k === "done" ? onDone() : onKey(k))}
      style={({ pressed }) => [s.key, tall && s.tall, { backgroundColor: colors[0], opacity: pressed ? 0.5 : 1 }]}
    >
      {typeof content === "string" ? <Text maxFontSizeMultiplier={1.3} style={[s.keyText, { color: colors[1] }]}>{content}</Text> : content}
    </Pressable>
  );
  return (
    <View ref={box} onLayout={() => around?.reveal(box.current)} style={{ gap: space.sm }}>
      <View style={{ flexDirection: "row", gap: GAP }}>
        <View style={{ flex: 4, gap: GAP }}>
          {ROWS.map((row) => (
            <View key={row[0]} style={{ flexDirection: "row", gap: GAP }}>
              {row.map((k, i) => key(k, NAMES[k] ?? k, i === 3 ? [c.secondary, c.primary] : [c.muted, c.foreground], k))}
            </View>
          ))}
        </View>
        <View style={{ flex: 1, gap: GAP }}>
          <View style={s.cell}>{key(BACK, "Delete the last digit", [c.secondary, c.primary], <Delete size={22} color={c.primary} />)}</View>
          <View style={s.cell}>{key("", "Clear", [c.secondary, c.primary], "C")}</View>
          <View style={{ flexDirection: "row", flex: 1 }}>{key("done", "Done", [c.primary, c.onPrimary], <Check size={24} color={c.onPrimary} />, true)}</View>
        </View>
      </View>
      {showResult ? <Result text={text} /> : null}
    </View>
  );
}

/** The pad of the popup. Holding the delete key clears everything. */
function BigPad({ onKey, onDone }: { onKey: (k: string) => void; onDone: () => void }) {
  const c = useColors();
  return (
    <View style={{ gap: space.md }}>
      <View style={[s.panel, { backgroundColor: c.secondary }]}>
        {BIG_ROWS.map((row) => (
          <View key={row[0]} style={{ flexDirection: "row" }}>
            {row.map((k, i) => (
              <Pressable
                key={k}
                accessibilityRole="button"
                accessibilityLabel={k === BACK ? "Delete the last digit" : (NAMES[k] ?? k)}
                accessibilityHint={k === BACK ? "Hold to clear" : undefined}
                onPress={() => onKey(k)}
                onLongPress={k === BACK ? () => onKey("") : undefined}
                style={({ pressed }) => [s.key, s.bigKey, pressed && { backgroundColor: c.muted }]}
              >
                {k === BACK ? <Delete size={24} color={c.foreground} /> : <Text maxFontSizeMultiplier={1.3} style={[s.bigKeyText, { color: i === 3 ? c.primary : c.foreground }]}>{k}</Text>}
              </Pressable>
            ))}
          </View>
        ))}
      </View>
      <Button title="Set amount" onPress={onDone} />
    </View>
  );
}

const GAP = 6;
const s = StyleSheet.create({
  text: { fontSize: 16, lineHeight: 26, fontWeight: "500", fontVariant: ["tabular-nums"] },
  bigText: { fontSize: 32, fontWeight: "700", fontVariant: ["tabular-nums"] },
  inside: { flex: 1, flexDirection: "row", alignItems: "center", gap: space.md },
  cell: { flexDirection: "row" },
  key: { flex: 1, height: 48, borderRadius: radius.input, alignItems: "center", justifyContent: "center" },
  tall: { height: "auto" },
  panel: { borderRadius: radius.card, padding: space.xs },
  bigKey: { height: 58 },
  bigKeyText: { fontSize: 24, fontWeight: "500" },
  keyText: { fontSize: 20, fontWeight: "600" },
});
