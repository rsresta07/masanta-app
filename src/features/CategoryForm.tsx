/** Name, type, icon and color of one category: under Categories, and in the page that picks one. */
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Button, CategoryIcon, Chips, confirm, Field, Labeled, Problem } from "@/components/ui";
import type { CategoryLook } from "@/core/types";
import { deleteCategory, saveCategory } from "@/data/categories";
import { clean } from "@/core/num";
import { BUCKET_ORDER, bucketLabel } from "@/lib/buckets";
import { COLOR_CHOICES, ICON_CHOICES } from "@/lib/look";
import { change } from "@/store";
import { tint, useColors } from "@/theme";

const ALL = [...BUCKET_ORDER, ""] as readonly string[]; // "" is income

/** `buckets` limits what it may count as; with one there is nothing to choose. `onDone` gets what was saved, or nothing after a delete. */
export function CategoryForm({ category, name: first = "", buckets = ALL, onDone }: { category?: CategoryLook; name?: string; buckets?: readonly string[]; onDone: (saved?: { name: string; bucket: string }) => void }) {
  const c = useColors();
  const [name, setName] = useState(category?.name ?? first);
  const [icon, setIcon] = useState(category?.icon ?? "");
  const [color, setColor] = useState(category?.color ?? "");
  const [bucket, setBucket] = useState(category ? category.bucket : buckets[0]);
  const [error, setError] = useState("");
  const save = () => {
    const problem = change((db) => saveCategory(db, { id: category?.id, name, icon, color, bucket }));
    if (problem) setError(problem);
    else onDone({ name: clean(name), bucket });
  };
  const grid = { flexDirection: "row", flexWrap: "wrap", gap: 8 } as const;
  return (
    <>
      <View style={{ alignItems: "center" }}><CategoryIcon size={64} name={name || "?"} look={{ icon, color }} /></View>
      {!category ? <Field label="Name" placeholder="Such as Gym or Pets" value={name} onChangeText={setName} /> : null}
      {buckets.length > 1 ? (
        <Labeled label="This counts as" hint={`Needs are things you must pay for. Wants are nice to have.${buckets.length > 2 ? " Savings are money you put away. Income is money you get." : ""}`}>
          <Chips wrap options={buckets.map((b) => ({ value: b, label: b ? bucketLabel(b) : "Income" }))} value={bucket} onChange={setBucket} />
        </Labeled>
      ) : null}
      <Labeled label="Icon"><View style={grid}>
        {ICON_CHOICES.map((i) => (
          <Pressable key={i} accessibilityRole="button" accessibilityLabel={i} accessibilityState={{ selected: icon === i }} onPress={() => setIcon(i)} style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: icon === i ? tint(c.primary, 0.3) : c.muted }}>
            <Text style={{ fontSize: 20 }}>{i}</Text>
          </Pressable>
        ))}
      </View></Labeled>
      <Labeled label="Color"><View style={grid}>
        {COLOR_CHOICES.map((h, i) => (
          <Pressable key={h} accessibilityRole="button" accessibilityLabel={`Color ${i + 1}`} accessibilityState={{ selected: color === h }} onPress={() => setColor(h)} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: h, borderWidth: color === h ? 4 : 0, borderColor: c.foreground }} />
        ))}
      </View></Labeled>
      <Problem text={error} />
      <Button title={category ? "Save" : "Add category"} onPress={save} />
      {category ? <Button title="Delete" variant="danger" onPress={() => confirm(`Delete "${category.name}"?`, "Its entries stay as they are.", "Delete", () => { change((db) => deleteCategory(db, category.id)); onDone(); })} /> : null}
    </>
  );
}
