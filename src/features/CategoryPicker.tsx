import { useMemo } from "react";
import { Pressable, View } from "react-native";
import { CategoryIcon, Field, Txt } from "@/components/ui";
import { categoryOptions } from "@/lib/look";
import { useWorkspace } from "@/store";
import { tint, useColors } from "@/theme";

const SHOWN = 8;

/** One field that finds a category and also names a new one. `onPick` gets the category's usual bucket. */
export function CategoryPicker({ kind, value, onPick, spendingOnly, savingsOnly }: { kind: "expense" | "income"; value: string; onPick: (name: string, bucket: string) => void; spendingOnly?: boolean; savingsOnly?: boolean }) {
  const c = useColors();
  const { looks, months } = useWorkspace();
  const options = useMemo(
    () => categoryOptions(kind, looks, months).filter((o) => (o.bucket === "Future You" ? !spendingOnly : !savingsOnly)),
    [kind, looks, months, spendingOnly, savingsOnly],
  );
  const typed = value.trim().toLowerCase();
  const chosen = options.find((o) => o.name.toLowerCase() === typed);
  const first = options.slice(0, SHOWN);
  const shown = chosen
    ? first.includes(chosen) ? first : [chosen, ...first.slice(0, SHOWN - 1)]
    : typed ? options.filter((o) => o.name.toLowerCase().includes(typed)).slice(0, SHOWN) : first;
  return (
    <View style={{ gap: 8 }}>
      <Field
        label="Category"
        placeholder="Tap one below, or type a new one"
        value={value}
        onChangeText={(t) => onPick(t, options.find((o) => o.name.toLowerCase() === t.trim().toLowerCase())?.bucket ?? "")}
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {shown.map((o) => (
          <Pressable
            key={o.name}
            accessibilityRole="button"
            accessibilityState={{ selected: o === chosen }}
            onPress={() => (o === chosen ? onPick("", "") : onPick(o.name, o.bucket))}
            style={{ width: "25%", alignItems: "center", gap: 4, paddingVertical: 8, paddingHorizontal: 2, borderRadius: 14, backgroundColor: o === chosen ? tint(c.primary, 0.18) : undefined }}
          >
            <CategoryIcon name={o.name} />
            <Txt kind="small" lines={1} bold={o === chosen}>{o.name}</Txt>
          </Pressable>
        ))}
      </View>
      {typed && !shown.length ? <Txt color="mutedText">New category: <Txt bold>{value.trim()}</Txt></Txt> : null}
    </View>
  );
}
