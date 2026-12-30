import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { CategoryIcon, Field, Txt } from "@/components/ui";
import { suggest, type Suggestion } from "@/lib/titles";
import { radius, space, tint, useColors } from "@/theme";

const LEAVE_MS = 150; // a tap on the list also leaves the field, and has to arrive first

/** A title, with titles used before in a list under it while typing. `onPick` gets the one that was tapped. */
export function TitleField({ label, placeholder, value, onChange, suggestions, onPick }: {
  label: string;
  placeholder?: string;
  value: string;
  onChange: (title: string) => void;
  suggestions: Suggestion[];
  onPick: (s: Suggestion) => void;
}) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(leaving.current), []);
  const list = open ? suggest(value, suggestions) : [];
  return (
    <View style={{ gap: space.xs }}>
      <Field
        label={label}
        placeholder={placeholder}
        value={value}
        autoComplete="off"
        onChangeText={(t) => { onChange(t); setOpen(true); }}
        onFocus={() => clearTimeout(leaving.current)}
        onBlur={() => { leaving.current = setTimeout(() => setOpen(false), LEAVE_MS); }}
        onSubmitEditing={() => setOpen(false)}
      />
      {list.length ? (
        <View style={[s.list, { borderColor: c.input, backgroundColor: c.card }]}>
          {list.map((o) => (
            <Pressable
              key={o.title}
              accessibilityRole="button"
              accessibilityLabel={o.category && o.category !== o.title ? `${o.title}, ${o.category}` : o.title}
              onPress={() => { onPick(o); setOpen(false); }}
              style={({ pressed }) => [s.option, pressed && { backgroundColor: tint(c.primary, 0.12) }]}
            >
              <CategoryIcon name={o.category || "Loan"} size={28} />
              <Txt lines={1} style={{ flexShrink: 1 }}>{o.title}</Txt>
              {o.category && o.category !== o.title ? <Txt kind="small" color="mutedText" lines={1} style={{ flex: 1, textAlign: "right" }}>{o.category}</Txt> : null}
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  list: { borderWidth: 1, borderRadius: radius.input, padding: space.xs },
  option: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.sm, borderRadius: radius.input },
});
