/** The building blocks every screen is made of. Look here before styling anything by hand. */
import { Check, ChevronDown, X, type LucideIcon } from "./icons";
import { createContext, use, useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import {
  Alert, BackHandler, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View,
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
        const hidden = y + h + space.lg - (top + height);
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
      <RevealScroll fill contentContainerStyle={{ padding: space.lg, paddingBottom: bottom + space.xl, gap: space.lg }}>{children}</RevealScroll>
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

export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[s.row, style]}>{children}</View>;
export const Between = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[s.between, style]}>{children}</View>;
export function Line() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: useColors().border }} />;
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

/** A row of choices; one is on. Scrolls sideways when it does not fit, or takes more lines with `wrap`. */
export function Chips<T extends string | number>({ options, value, onChange, wrap }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; wrap?: boolean }) {
  const c = useColors();
  const chips = options.map((o) => {
    const on = o.value === value;
    return (
      <Pressable key={o.value} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(o.value)} style={[s.chip, { backgroundColor: on ? c.primary : c.secondary }]}>
        <Text style={{ color: on ? c.onPrimary : c.onSecondary, fontSize: 14, fontWeight: "600" }}>{o.label}</Text>
      </Pressable>
    );
  });
  if (wrap) return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>{chips}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }}>
      {chips}
    </ScrollView>
  );
}

// ---- forms ----
export function Field({ label, style, ...props }: TextInputProps & { label?: string }) {
  const c = useColors();
  return (
    <View style={{ gap: space.xs, flexShrink: 1 }}>
      {label ? <Txt kind="small" color="mutedText">{label}</Txt> : null}
      <TextInput
        accessibilityLabel={label ?? props.placeholder}
        placeholderTextColor={c.mutedText}
        style={[s.input, { color: c.foreground, backgroundColor: c.background, borderColor: c.input }, style]}
        {...props}
      />
    </View>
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
  const c = useColors();
  const around = use(AroundContext);
  const field = useRef<ViewRef>(null);
  const picked = options.find((o) => o.value === value);
  return (
    <View style={{ gap: space.xs, flexShrink: 1 }}>
      {label ? <Txt kind="small" color="mutedText">{label}</Txt> : null}
      <Pressable ref={field} accessibilityRole="button" accessibilityLabel={`${label ?? placeholder}: ${picked?.label ?? "none"}`} onPress={() => around?.drop(field.current, { options: options.map((o) => ({ label: o.label, picked: o.value === value, pick: () => onChange(o.value) })) })} style={[s.input, { backgroundColor: c.background, borderColor: c.input, flexDirection: "row", alignItems: "center", gap: 4 }]}>
        <Txt lines={1} color={picked ? "foreground" : "mutedText"} style={{ flex: 1 }}>{picked?.label ?? placeholder}</Txt>
        <ChevronDown size={16} color={c.mutedText} />
      </Pressable>
    </View>
  );
}

export const Problem = ({ text }: { text: string }) => (text ? <Txt kind="small" color="destructive">{text}</Txt> : null);

/** Asks before something that can't be undone. */
export function confirm(title: string, detail: string, action: string, onYes: () => void) {
  if (Platform.OS === "web") return onYes(); // Alert does nothing in a browser
  Alert.alert(title, detail, [{ text: "Cancel", style: "cancel" }, { text: action, style: "destructive", onPress: onYes }]);
}

/** Slides up from below. A tap outside, the X and Android's Back all close it. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay }]} />
        <View style={[s.sheet, { backgroundColor: c.card }]}>
          <Between style={{ paddingLeft: space.xl, paddingRight: space.sm, paddingTop: space.sm }}>
            <Txt kind="title" lines={1} style={{ flex: 1 }}>{title}</Txt>
            <IconButton icon={X} label="Close" onPress={onClose} />
          </Between>
          <RevealScroll contentContainerStyle={{ padding: space.xl, paddingTop: space.sm, paddingBottom: bottom + space.xl, gap: space.lg }}>{children}</RevealScroll>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ---- pictures ----
export function CategoryIcon({ name, size = 40, look }: { name: string; size?: number; look?: { icon?: string; color?: string } }) {
  const { looks } = useWorkspace();
  const base = lookOf(name, looks);
  const icon = look?.icon || base.icon;
  const color = look?.color || base.color;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: tint(color, 0.2) }}>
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
  chip: { minHeight: 40, paddingHorizontal: space.lg, borderRadius: radius.pill, justifyContent: "center" },
  input: { minHeight: 46, borderWidth: 1, borderRadius: radius.input, paddingHorizontal: space.md, fontSize: 16 },
  menu: { position: "absolute", borderWidth: 1, borderRadius: radius.input, overflow: "hidden", elevation: 6, boxShadow: "0 4px 16px #00000026" },
  option: { height: 48, flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md, borderRadius: radius.input },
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
