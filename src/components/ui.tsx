/** The building blocks every screen is made of. Look here before styling anything by hand. */
import { ArrowLeft, Check, ChevronDown, ChevronRight, X, type LucideIcon } from "./icons";
import { createContext, memo, use, useEffect, useEffectEvent, useRef, useState, type ComponentRef, type ReactNode } from "react";
import {
  Alert, Animated, BackHandler, Easing, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, useWindowDimensions, View,
  type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { lookOf } from "@/lib/look";
import { useWorkspace } from "@/store";
import { radius, space, tint, useColors, type ColorName } from "@/theme";

// ---- text ----
const TEXT = {
  hero: { fontSize: 36, fontWeight: "700", letterSpacing: -0.8 },
  title: { fontSize: 17, fontWeight: "700" },
  value: { fontSize: 16, fontWeight: "500" },
  body: { fontSize: 15 },
  small: { fontSize: 13 },
} as const satisfies Record<string, TextStyle>;

export function Txt({ kind = "body", color = "foreground", bold, amount, lines, style, children }: {
  kind?: keyof typeof TEXT;
  color?: ColorName;
  bold?: boolean;
  /** Money: bold digits of equal width, so columns line up. */
  amount?: boolean;
  lines?: number;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
}) {
  const c = useColors();
  return (
    <Text numberOfLines={lines} style={[TEXT[kind], { color: c[color] }, bold && s.bold, amount && s.amount, style]}>
      {children}
    </Text>
  );
}

// ---- layout ----
type ViewRef = ComponentRef<typeof View>;
interface Menu {
  options: { label: string; picked: boolean; pick: () => void }[];
}
interface Around {
  /** Scrolls until something is fully in view. */
  reveal: (view: ViewRef | null) => void;
  /** Drops a list down right under a field, over the page. */
  drop: (field: ViewRef | null, menu: Menu) => void;
}
/** The page or sheet around a field. */
export const AroundContext = createContext<Around | null>(null);

const OPTION = 48;
const MENU_WIDTH = 180;

function RevealScroll({ children, fill, contentContainerStyle }: { children: ReactNode; fill?: boolean; contentContainerStyle: StyleProp<ViewStyle> }) {
  const c = useColors();
  const frame = useRef<ViewRef>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  const [menu, setMenu] = useState<(Menu & { box: ViewStyle; height: number }) | null>(null);
  const reveal = (view: ViewRef | null) =>
    view?.measureInWindow((_x, y, _w, h) =>
      frame.current?.measureInWindow((_fx, top, _fw, height) => {
        const hidden = Math.min(y + h + space.lg - (top + height), y - top - space.sm); // of something tall, the top stays in view
        if (hidden > 0) scroll.current?.scrollTo({ y: offset.current + hidden, animated: true });
      }),
    );
  const drop = (field: ViewRef | null, next: Menu) => {
    Keyboard.dismiss();
    field?.measureInWindow((x, y, w, h) =>
      frame.current?.measureInWindow((left, top, width, height) => {
        const above = y - top - space.sm;
        const below = top + height - (y + h) - space.sm;
        const wanted = Math.min(next.options.length * OPTION + 2 * space.xs + 2, 6.5 * OPTION);
        const up = below < wanted && above > below; // not enough room under it
        const wide = Math.max(w, MENU_WIDTH);
        setMenu({
          ...next,
          height: Math.min(wanted, Math.max(above, below)),
          box: { width: wide, left: Math.min(x - left, width - wide - space.sm), ...(up ? { bottom: top + height - y + space.xs } : { top: y + h - top + space.xs }) },
        });
      }),
    );
  };
  useEffect(() => {
    if (!menu) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setMenu(null);
      return true;
    });
    return () => sub.remove();
  }, [menu]);
  const at = menu ? menu.options.findIndex((o) => o.picked) : -1;
  return (
    <AroundContext value={{ reveal, drop }}>
      <View ref={frame} collapsable={false} style={fill ? { flex: 1 } : { flexShrink: 1 }}>
        <ScrollView ref={scroll} onScroll={(e) => { offset.current = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={32} contentContainerStyle={contentContainerStyle} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
        {menu ? (
          <>
            <Pressable accessibilityLabel="Close the list" onPress={() => setMenu(null)} style={StyleSheet.absoluteFill} />
            <View style={[s.menu, menu.box, { maxHeight: menu.height, backgroundColor: c.card, borderColor: c.input }]}>
              <ScrollView contentOffset={{ x: 0, y: Math.max(0, at * OPTION - 2 * OPTION) }} contentContainerStyle={{ padding: space.xs }} keyboardShouldPersistTaps="handled">
                {menu.options.map((o, i) => (
                  <Pressable
                    key={i}
                    accessibilityRole="menuitem"
                    accessibilityState={{ selected: o.picked }}
                    onPress={() => {
                      setMenu(null);
                      o.pick();
                    }}
                    style={({ pressed }) => [s.option, (pressed || o.picked) && { backgroundColor: tint(c.primary, 0.12) }]}
                  >
                    <Txt bold={o.picked} lines={1} style={{ flex: 1 }}>{o.label}</Txt>
                    {o.picked ? <Check size={18} color={c.primary} /> : null}
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          </>
        ) : null}
      </View>
    </AroundContext>
  );
}

/** A scrolling page of cards. */
export function Screen({ children }: { children: ReactNode }) {
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior="padding" keyboardVerticalOffset={90}>
      <RevealScroll fill contentContainerStyle={{ padding: space.lg, paddingTop: space.sm, paddingBottom: bottom + space.xl, gap: space.lg }}>{children}</RevealScroll>
    </KeyboardAvoidingView>
  );
}

export function Card({ title, note, right, children, style }: { title?: string; note?: string; right?: ReactNode; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <View style={[s.card, { backgroundColor: c.card }, style]}>
      {title ? (
        <View style={s.between}>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt kind="title">{title}</Txt>
            {note ? <Txt kind="small" color="mutedText">{note}</Txt> : null}
          </View>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** A card that shows only its title and `note` until it is tapped. */
export function FoldCard({ title, note, noteColor = "mutedText", children }: { title: string; note: string; noteColor?: ColorName; children: ReactNode }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <View style={[s.card, { backgroundColor: c.card, paddingVertical: space.md }]}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${title}: ${note}`} onPress={() => setOpen(!open)} style={[s.between, { minHeight: 44 }]}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt kind="title">{title}</Txt>
          <Txt kind="small" color={noteColor}>{note}</Txt>
        </View>
        <ChevronDown size={20} color={c.mutedText} style={open ? { transform: [{ rotate: "180deg" }] } : undefined} />
      </Pressable>
      {open ? children : null}
    </View>
  );
}

export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[s.row, style]}>{children}</View>;
export const Between = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[s.between, style]}>{children}</View>;
export function Line() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: useColors().border }} />;
}

/** A row that opens a page or a popup: what it is, and in `hint` what is in there or how it is set now. */
export function LinkRow({ icon: Icon, label, hint, open, onPress }: { icon: LucideIcon; label: string; hint: string; /** Only `FoldRow` gives it. */ open?: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${hint}`}
      accessibilityState={open === undefined ? undefined : { expanded: open }}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space.lg, minHeight: 68, marginHorizontal: -space.sm, paddingHorizontal: space.sm, paddingVertical: space.sm, borderRadius: radius.input, backgroundColor: pressed ? c.muted : undefined })}
    >
      <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: tint(c.primary, 0.15) }}>
        <Icon size={22} color={c.primary} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt style={{ fontWeight: "600" }}>{label}</Txt>
        <Txt kind="small" color="mutedText">{hint}</Txt>
      </View>
      {open === undefined ? <ChevronRight size={18} color={c.mutedText} /> : <ChevronDown size={18} color={c.mutedText} style={open ? { transform: [{ rotate: "180deg" }] } : undefined} />}
    </Pressable>
  );
}

/** A row that unfolds `children` under it, and scrolls so that they are in view. */
export function FoldRow({ icon, label, hint, open, onPress, children }: { icon: LucideIcon; label: string; hint: string; open: boolean; onPress: () => void; children: ReactNode }) {
  const around = use(AroundContext);
  const all = useRef<ViewRef>(null);
  return (
    <View ref={all} collapsable={false}>
      <LinkRow icon={icon} label={label} hint={hint} open={open} onPress={onPress} />
      {open ? <FoldBody onReady={() => around?.reveal(all.current)}>{children}</FoldBody> : null}
    </View>
  );
}
function FoldBody({ onReady, children }: { onReady: () => void; children: ReactNode }) {
  const seen = useRef(false); // later it only grows because of what the person does in it
  return (
    <View style={{ gap: space.md, paddingTop: space.xs, paddingBottom: space.lg }} onLayout={() => { if (!seen.current) onReady(); seen.current = true; }}>
      {children}
    </View>
  );
}

/** A total that unfolds how it is made up: the facts in `children`, above it. */
export function Total({ label, value, color, children }: { label: string; value: string; color?: ColorName; children: ReactNode }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Line />
      {open ? children : null}
      {open ? <Line /> : null}
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${label}: ${value}`} accessibilityHint="How it is worked out" onPress={() => setOpen(!open)} style={[s.between, { minHeight: 44, marginVertical: -space.xs }]}>
        <Txt bold style={{ flex: 1 }}>{label}</Txt>
        <Txt kind="title" amount color={color}>{value}</Txt>
        <ChevronDown size={18} color={c.mutedText} style={open ? { transform: [{ rotate: "180deg" }] } : undefined} />
      </Pressable>
    </>
  );
}

/** "Income ........ NPR 30,000" */
export function Fact({ label, hint, value, strong, color }: { label: string; hint?: string; value: string; strong?: boolean; color?: ColorName }) {
  return (
    <Between>
      <View style={{ flex: 1 }}>
        <Txt color={strong ? "foreground" : "mutedText"} bold={strong}>{label}</Txt>
        {hint ? <Txt kind="small" color="mutedText">{hint}</Txt> : null}
      </View>
      <Txt amount color={color}>{value}</Txt>
    </Between>
  );
}

// ---- buttons ----
type Variant = "primary" | "secondary" | "danger" | "ghost";
export function Button({ title, onPress, variant = "primary", icon: Icon, disabled, small, name }: {
  title: string;
  /** For screen readers, when several buttons on a page have the same title. */
  name?: string;
  onPress: () => void;
  variant?: Variant;
  icon?: LucideIcon;
  disabled?: boolean;
  small?: boolean;
}) {
  const c = useColors();
  const [bg, fg] = {
    primary: [c.primary, c.onPrimary], secondary: [c.secondary, c.onSecondary], danger: [c.destructive, c.onDestructive], ghost: ["transparent", c.primary],
  }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [s.button, small && s.buttonSmall, { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.7 : 1 }]}
    >
      {Icon ? <Icon size={18} color={fg} /> : null}
      <Text style={{ color: fg, fontSize: small ? 14 : 16, fontWeight: "600" }}>{title}</Text>
    </Pressable>
  );
}

export function IconButton({ icon: Icon, label, onPress, color = "mutedText" }: { icon: LucideIcon; label: string; onPress: () => void; color?: ColorName }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [s.iconButton, pressed && { backgroundColor: c.muted }]}>
      <Icon size={20} color={c[color]} />
    </Pressable>
  );
}

/** A name over something that has none of its own, such as chips or a grid, and one line on what to pick. */
export function Labeled({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <View style={{ gap: space.sm }}>
      <View>
        <Txt kind="small" color="mutedText">{label}</Txt>
        {hint ? <Txt kind="small" color="mutedText">{hint}</Txt> : null}
      </View>
      {children}
    </View>
  );
}

export interface Choice<T extends string | number> {
  value: T;
  label: string;
  /** A second, quieter line, such as what an account holds. */
  detail?: string;
  icon?: ReactNode;
}

/** A row of choices; one is on, or several when `value` is a list. Scrolls sideways when it does not fit and keeps the chosen one in sight, or takes more lines with `wrap`. */
export function Chips<T extends string | number>({ options, value, onChange, wrap }: { options: Choice<T>[]; value: T | null | readonly T[]; onChange: (v: T) => void; wrap?: boolean }) {
  const c = useColors();
  const row = useRef<ComponentRef<typeof ScrollView>>(null);
  const places = useRef(new Map<T, { x: number; width: number }>());
  const width = useRef(0);
  const showChosen = (animated: boolean) => {
    const at = value === null || typeof value === "object" ? undefined : places.current.get(value);
    if (at && width.current) row.current?.scrollTo({ x: Math.max(0, at.x - (width.current - at.width) / 2), animated });
  };
  const follow = useEffectEvent(() => showChosen(true));
  useEffect(() => follow(), [value]);
  const chips = options.map((o) => {
    const on = typeof value === "object" && value ? value.includes(o.value) : o.value === value;
    const color = on ? c.onPrimary : c.onSecondary;
    return (
      <Pressable
        key={o.value}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        hitSlop={{ top: 4, bottom: 4 }}
        onPress={() => onChange(o.value)}
        onLayout={(e) => {
          places.current.set(o.value, e.nativeEvent.layout);
          if (on) showChosen(false);
        }}
        style={[s.chip, { backgroundColor: on ? c.primary : c.secondary }]}
      >
        {o.icon}
        <View>
          <Text style={{ color, fontSize: 14, fontWeight: "600" }}>{o.label}</Text>
          {o.detail ? <Text style={{ color, fontSize: 13, fontVariant: ["tabular-nums"] }}>{o.detail}</Text> : null}
        </View>
      </Pressable>
    );
  });
  if (wrap) return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>{chips}</View>;
  return (
    <ScrollView
      ref={row}
      horizontal
      showsHorizontalScrollIndicator={false}
      onLayout={(e) => { width.current = e.nativeEvent.layout.width; showChosen(false); }}
      contentContainerStyle={{ gap: space.sm }}
      keyboardShouldPersistTaps="handled"
      style={{ flexGrow: 0 }}
    >
      {chips}
    </ScrollView>
  );
}

/** The main choice of a page: a few equal parts in one bar, which changes what is under it. */
export function Tabs<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const c = useColors();
  return (
    <View accessibilityRole="tablist" style={[s.tabs, { backgroundColor: c.secondary }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(o.value)} style={[s.tab, on && { backgroundColor: c.primary }]}>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ color: on ? c.onPrimary : c.onSecondary, fontSize: 15, fontWeight: "600" }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---- forms ----
/** How far the content of a field is from its edge, the outline included. */
const FIELD_EDGE = 14;

const PlainContext = createContext(false);

/** The fields in it have no box, only a thin line under them: for a long form such as Add. A `Sheet` or `Page` opened from it has boxes again. */
export const PlainFields = ({ children }: { children: ReactNode }) => <PlainContext value={true}>{children}</PlainContext>;

/** How a field is drawn: `box(on, pressed)`, green while it is `on` (typed in, or open). `edge` is how far the content is from the left side, `behind` the color behind it. */
export function useFieldBox(): { box: (on?: boolean, pressed?: boolean) => ViewStyle; edge: number; behind: string } {
  const c = useColors();
  const plain = use(PlainContext);
  const row: ViewStyle = { minHeight: 52, flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.sm };
  if (plain) return { edge: 0, behind: c.card, box: (on, pressed) => ({ ...row, borderBottomWidth: 1.5, borderColor: on ? c.primary : c.border, opacity: pressed ? 0.6 : 1 }) };
  return {
    edge: FIELD_EDGE, behind: c.background,
    box: (on, pressed) => ({ ...row, paddingHorizontal: FIELD_EDGE - 1.5, borderWidth: 1.5, borderRadius: radius.input, borderColor: on ? c.primary : c.input, backgroundColor: pressed ? c.muted : c.background }),
  };
}

/** What is in the box: an icon, the name small on top, the value under it. */
export function FieldInside({ label, icon: Icon, on, children, right }: { label?: string; icon?: LucideIcon; on?: boolean; children: ReactNode; right?: ReactNode }) {
  const c = useColors();
  return (
    <>
      {Icon ? <Icon size={20} color={on ? c.primary : c.mutedText} /> : null}
      <View style={{ flex: 1, gap: 1 }}>
        {label ? <Txt kind="small" color={on ? "primary" : "mutedText"}>{label}</Txt> : null}
        {children}
      </View>
      {right}
    </>
  );
}

/** Text to type. `style` is for the box. */
export function Field({ label, icon, style, onFocus, onBlur, ...props }: Omit<TextInputProps, "style"> & { label?: string; icon?: LucideIcon; style?: StyleProp<ViewStyle> }) {
  const { box } = useFieldBox();
  const c = useColors();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [on, setOn] = useState(false);
  return (
    // The name and the edge belong to the field too: a tap there starts typing.
    <Pressable accessible={false} tabIndex={-1} onPress={() => input.current?.focus()} style={[box(on), { flexShrink: 1 }, style]}>
      <FieldInside label={label} icon={icon} on={on}>
        <TextInput
          ref={input}
          accessibilityLabel={label ?? props.placeholder}
          placeholderTextColor={c.mutedText}
          selectionColor={c.primary}
          onFocus={(e) => { setOn(true); onFocus?.(e); }}
          onBlur={(e) => { setOn(false); onBlur?.(e); }}
          style={[s.input, { color: c.foreground }]}
          {...props}
        />
      </FieldInside>
    </Pressable>
  );
}

/** A dropdown: the list opens right under the field. It needs a `Screen` or `Sheet` around it. */
export function Select<T extends string | number>({ label, value, options, onChange, placeholder = "Choose" }: {
  label?: string;
  value: T | null;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  placeholder?: string;
}) {
  const { box } = useFieldBox();
  const c = useColors();
  const around = use(AroundContext);
  const field = useRef<ViewRef>(null);
  const picked = options.find((o) => o.value === value);
  return (
    <Pressable
      ref={field}
      accessibilityRole="button"
      accessibilityLabel={`${label ?? placeholder}: ${picked?.label ?? "none"}`}
      onPress={() => around?.drop(field.current, { options: options.map((o) => ({ label: o.label, picked: o.value === value, pick: () => onChange(o.value) })) })}
      style={({ pressed }) => [box(false, pressed), { flexShrink: 1 }]}
    >
      <FieldInside label={label} right={<ChevronDown size={18} color={c.mutedText} />}>
        <Txt kind="value" lines={1} color={picked ? "foreground" : "mutedText"}>{picked?.label ?? placeholder}</Txt>
      </FieldInside>
    </Pressable>
  );
}

export const Problem = ({ text }: { text: string }) => (text ? <Txt kind="small" color="destructive">{text}</Txt> : null);

/** Asks before something that can't be undone. */
export function confirm(title: string, detail: string, action: string, onYes: () => void) {
  if (Platform.OS === "web") return onYes(); // Alert does nothing in a browser
  Alert.alert(title, detail, [{ text: "Cancel", style: "cancel" }, { text: action, style: "destructive", onPress: onYes }]);
}

/** Keeps what it shows as it was once `live` is off, so a sheet does not empty or change while it goes down. */
const Still = memo(function Still({ children }: { live: boolean; children: ReactNode }) {
  return children;
}, (_, next) => !next.live);

/** Slides up from below, while the dark behind it fades in where it is. A tap outside, the X and Android's Back all close it. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  const screen = useWindowDimensions();
  const [shown, setShown] = useState(open); // stays on until it has gone down
  const [height, setHeight] = useState(0);
  const [up] = useState(() => new Animated.Value(0));
  if (open && !shown) setShown(true);
  const measured = height > 0;
  useEffect(() => {
    if (!shown || !measured) return;
    const move = Animated.timing(up, { toValue: open ? 1 : 0, duration: open ? 280 : 200, easing: open ? Easing.out(Easing.cubic) : Easing.in(Easing.quad), useNativeDriver: Platform.OS !== "web" });
    move.start(({ finished }) => {
      if (!finished || open) return;
      setShown(false);
      setHeight(0);
    });
    return () => move.stop();
  }, [open, shown, measured, up]);
  return (
    <Modal visible={shown} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay, opacity: up }]}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1 }} />
      </Animated.View>
      <KeyboardAvoidingView behavior="padding" pointerEvents="box-none" style={{ flex: 1, justifyContent: "flex-end" }}>
        <Animated.View
          onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
          style={[s.sheet, { backgroundColor: c.card, transform: [{ translateY: up.interpolate({ inputRange: [0, 1], outputRange: [height || screen.height, 0] }) }] }]}
        >
          <Still live={open}>
            <Between style={{ paddingLeft: space.xl, paddingRight: space.sm, paddingTop: space.sm }}>
              <Txt kind="title" lines={1} style={{ flex: 1 }}>{title}</Txt>
              <IconButton icon={X} label="Close" onPress={onClose} />
            </Between>
            <RevealScroll contentContainerStyle={{ padding: space.xl, paddingTop: space.sm, paddingBottom: bottom + space.xl, gap: space.lg }}><PlainContext value={false}>{children}</PlainContext></RevealScroll>
          </Still>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/**
 * A button for how something is shown, such as a filter. High on the screen its popup drops down right under it;
 * lower there is no room, so it is a `Sheet`. `children` gets a function that closes it.
 */
export function PopupButton({ icon, label, title, color, children }: { icon: LucideIcon; label: string; title: string; color?: ColorName; children: (close: () => void) => ReactNode }) {
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  const screen = useWindowDimensions();
  const button = useRef<ViewRef>(null);
  const [open, setOpen] = useState<{ top: number; right: number } | "sheet" | null>(null);
  const close = () => setOpen(null);
  const show = () => {
    Keyboard.dismiss();
    button.current?.measureInWindow((x, y, w, h) => setOpen(y + h < screen.height / 3 ? { top: y + h + space.xs, right: Math.max(space.lg, screen.width - x - w) } : "sheet"));
  };
  const under = open !== "sheet" ? open : null;
  return (
    <>
      <View ref={button} collapsable={false}><IconButton icon={icon} label={label} color={color} onPress={show} /></View>
      <Sheet open={open === "sheet"} onClose={close} title={title}>{open === "sheet" ? children(close) : null}</Sheet>
      <Modal visible={!!under} transparent animationType="fade" onRequestClose={close} statusBarTranslucent navigationBarTranslucent>
        <Pressable accessibilityLabel="Close" onPress={close} style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay }]} />
        {under ? (
          <View style={[s.popup, { backgroundColor: c.card, top: under.top, right: under.right, width: Math.min(340, screen.width - under.right - space.lg), maxHeight: screen.height - under.top - bottom - space.lg }]}>
            <RevealScroll contentContainerStyle={{ padding: space.xl, gap: space.lg }}>
              <Txt kind="title">{title}</Txt>
              {children(close)}
            </RevealScroll>
          </View>
        ) : null}
      </Modal>
    </>
  );
}

/** A whole page on top of a form, which keeps what was typed. The arrow and Android's Back both go back. Render it only while open. */
export function Page({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  const c = useColors();
  const { top } = useSafeAreaInsets();
  return (
    <Modal visible animationType="slide" onRequestClose={onBack} statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, backgroundColor: c.background, paddingTop: top }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.xs, minHeight: 56, paddingHorizontal: space.sm }}>
          <IconButton icon={ArrowLeft} label="Back" color="foreground" onPress={onBack} />
          <Txt lines={1} style={{ flex: 1, fontSize: 18, fontWeight: "700" }}>{title}</Txt>
        </View>
        <Screen key={title}><PlainContext value={false}>{children}</PlainContext></Screen>
      </View>
    </Modal>
  );
}

// ---- pictures ----
export function CategoryIcon({ name, size = 40, square, look }: { name: string; size?: number; /** A tile with round corners, for a grid. */ square?: boolean; look?: { icon?: string; color?: string } }) {
  const { looks } = useWorkspace();
  const base = lookOf(name, looks);
  const icon = look?.icon || base.icon;
  const color = look?.color || base.color;
  return (
    <View style={{ width: size, height: size, borderRadius: square ? size * 0.28 : size / 2, alignItems: "center", justifyContent: "center", backgroundColor: tint(color, square ? 0.3 : 0.2) }}>
      <Text style={{ fontSize: size * 0.45, color, fontWeight: "700" }}>{icon}</Text>
    </View>
  );
}

/** A thin progress bar. `ghost` is drawn paler behind `value`. */
export function Bar({ value, ghost = 0, max, color, height = 6 }: { value: number; ghost?: number; max: number; color?: string; height?: number }) {
  const c = useColors();
  const fill = color ?? c.primary;
  const width = (v: number) => `${max > 0 ? Math.min(100, Math.max(v > 0 ? 2 : 0, (v / max) * 100)) : 0}%` as const;
  return (
    <View style={{ height, borderRadius: height, backgroundColor: c.muted, overflow: "hidden" }}>
      {ghost > 0 ? <View style={[s.fill, { width: width(ghost), backgroundColor: tint(fill, 0.4) }]} /> : null}
      <View style={[s.fill, { width: width(value), backgroundColor: fill }]} />
    </View>
  );
}

const s = StyleSheet.create({
  bold: { fontWeight: "700" },
  amount: { fontWeight: "700", fontVariant: ["tabular-nums"] },
  card: { borderRadius: radius.card, padding: space.xl, gap: space.md },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md },
  button: { minHeight: 48, paddingHorizontal: space.xl, borderRadius: radius.pill, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm },
  buttonSmall: { minHeight: 44, paddingHorizontal: space.lg },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  chip: { minHeight: 40, paddingHorizontal: 14, paddingVertical: space.xs, borderRadius: radius.pill, flexDirection: "row", alignItems: "center", gap: space.sm },
  tabs: { flexDirection: "row", padding: space.xs, borderRadius: radius.pill },
  tab: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.pill, paddingHorizontal: space.sm },
  // The box around it shows where one types, so the browser preview needs no outline of its own.
  input: { minHeight: 26, padding: 0, fontSize: 16, fontWeight: "500", ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null) },
  menu: { position: "absolute", borderWidth: 1, borderRadius: radius.input, overflow: "hidden", elevation: 6, boxShadow: "0 4px 16px #00000026" },
  option: { height: 48, flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md, borderRadius: radius.input },
  popup: { position: "absolute", borderRadius: radius.card, overflow: "hidden" },
  sheet: { maxHeight: "90%", borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet },
  fill: { position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: 99 },
});

/** An on/off switch in the app's green. */
export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (on: boolean) => void }) {
  const c = useColors();
  return (
    <Between style={{ minHeight: 44 }}>
      <Txt style={{ flex: 1 }}>{label}</Txt>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: c.primary, false: c.border }} thumbColor={c.card} {...(Platform.OS === "web" ? { activeThumbColor: c.card } : null)} />
    </Between>
  );
}
