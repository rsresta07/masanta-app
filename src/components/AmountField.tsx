/**
 * A number field with the app's own number pad, which can also do sums.
 * The pad is part of the form: it opens under the field and covers nothing. Fields that share a line go in one
 * `PadRow`, so the pad takes the full width under that line.
 */
import { Check, Delete } from "lucide-react-native";
import { createContext, use, useEffect, useEffectEvent, useId, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Keyboard, Pressable, StyleSheet, Text, View } from "react-native";
import { BACK, isSum, press, readable, toPad, total } from "@/lib/numpad";
import { radius, space, useColors } from "@/theme";
import { AroundContext, Txt } from "./ui";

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
  signed?: boolean;
  onChangeText: (value: string) => void;
}
const PadContext = createContext<{ open: Open | null; setOpen: (o: Open | null) => void; alone?: boolean } | null>(null);

// One pad at a time in the whole app, and never together with the phone's keyboard.
let closeCurrent: (() => void) | null = null;

export function PadRow({ children, alone }: { children: ReactNode; /** One field with the full width. */ alone?: boolean }) {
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
    const text = k === "" ? "" : press(open.text, k, open.signed);
    setState({ ...open, text });
    const result = total(text);
    open.onChangeText(result === null ? "" : String(result));
  };
  return (
    <PadContext value={{ open, setOpen, alone }}>
      <View style={{ gap: space.sm }}>
        {children}
        {open ? <Pad key={open.id} text={open.text} showResult={!alone} onKey={key} onDone={close} /> : null}
      </View>
    </PadContext>
  );
}

export function AmountField(props: FieldProps) {
  const row = use(PadContext);
  return row ? <Box {...props} /> : <PadRow alone><Box {...props} /></PadRow>;
}

function Box({ label, name, value, onChangeText, autoFocus, signed, big }: FieldProps) {
  const c = useColors();
  const id = useId();
  const { open, setOpen, alone } = use(PadContext)!;
  const on = open?.id === id;
  const shown = readable(on ? open.text : toPad(value));
  const latest = useRef(onChangeText); // always the newest one, also while the pad stays open
  useEffect(() => { latest.current = onChangeText; });
  const start = () => setOpen({ id, text: toPad(value), signed, onChangeText: (v) => latest.current(v) });
  const first = useEffectEvent(() => { if (autoFocus) start(); });
  useEffect(() => first(), []);
  return (
    <View style={{ gap: space.xs, flexShrink: 1 }}>
      {label ? <Txt kind="small" color="mutedText">{label}</Txt> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: on }}
        accessibilityLabel={`${label ?? name ?? "Amount"}: ${value || "empty"}`}
        onPress={() => (on ? setOpen(null) : start())}
        style={[s.field, big && s.big, { backgroundColor: c.background, borderColor: on ? c.primary : c.input }]}
      >
        <Text numberOfLines={1} adjustsFontSizeToFit={big} style={[big ? s.bigText : s.text, s.typed, { color: shown ? c.foreground : c.mutedText }]}>{shown || "0"}</Text>
        {on && alone ? <Result text={open.text} /> : null}
      </Pressable>
    </View>
  );
}

const ROWS = [["1", "2", "3", "÷"], ["4", "5", "6", "×"], ["7", "8", "9", "−"], [".", "0", "00", "+"]];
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

const GAP = 6;
const s = StyleSheet.create({
  field: { minHeight: 46, borderWidth: 1, borderRadius: radius.input, paddingHorizontal: space.md, flexDirection: "row", alignItems: "center", gap: space.sm },
  big: { minHeight: 64 },
  text: { fontSize: 16, fontVariant: ["tabular-nums"] },
  bigText: { fontSize: 32, fontWeight: "700", fontVariant: ["tabular-nums"] },
  typed: { flex: 1 },
  cell: { flexDirection: "row" },
  key: { flex: 1, height: 48, borderRadius: radius.input, alignItems: "center", justifyContent: "center" },
  tall: { height: "auto" },
  keyText: { fontSize: 20, fontWeight: "600" },
});
