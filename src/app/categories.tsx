/** Categories: icon, color, and whether they are needs, wants or savings. */
import { Plus } from "@/components/icons";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Button, Card, CategoryIcon, Chips, confirm, Field, Labeled, Problem, Screen, Sheet, Txt } from "@/components/ui";
import type { CategoryLook } from "@/core/types";
import { deleteCategory, saveCategory } from "@/data/categories";
import { BUCKET_ORDER, bucketLabel } from "@/lib/buckets";
import { COLOR_CHOICES, ICON_CHOICES } from "@/lib/look";
import { change, useWorkspace } from "@/store";
import { tint, useColors } from "@/theme";

export default function Categories() {
  const { looks } = useWorkspace();
  const c = useColors();
  const [edit, setEdit] = useState<CategoryLook | "new" | null>(null);
  return (
    <Screen>
      <Button title="New category" icon={Plus} variant="secondary" onPress={() => setEdit("new")} />
      <Txt kind="small" color="mutedText">Tap a category to change its icon, its color or what it counts as.</Txt>
      <Card style={{ gap: 0 }}>
        {looks.map((l) => (
          <Pressable key={l.id} accessibilityRole="button" onPress={() => setEdit(l)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, borderRadius: 12, backgroundColor: pressed ? c.muted : undefined })}>
            <CategoryIcon name={l.name} />
            <View style={{ flex: 1 }}>
              <Txt lines={1}>{l.name}</Txt>
              <Txt kind="small" color="mutedText">{l.bucket ? bucketLabel(l.bucket) : "Income"}{l.uses ? ` · used ${l.uses === 1 ? "once" : `${l.uses} times`} in 90 days` : ""}</Txt>
            </View>
          </Pressable>
        ))}
      </Card>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit === "new" ? "New category" : edit ? edit.name : ""}>
        {edit ? <CategoryForm category={edit === "new" ? null : edit} onDone={() => setEdit(null)} /> : null}
      </Sheet>
    </Screen>
  );
}

function CategoryForm({ category, onDone }: { category: CategoryLook | null; onDone: () => void }) {
  const c = useColors();
  const [name, setName] = useState(category?.name ?? "");
  const [icon, setIcon] = useState(category?.icon ?? "");
  const [color, setColor] = useState(category?.color ?? "");
  const [bucket, setBucket] = useState(category ? category.bucket : "Fundamentals");
  const [error, setError] = useState("");
  const save = () => {
    const problem = change((db) => saveCategory(db, { id: category?.id, name, icon, color, bucket }));
    if (problem) setError(problem);
    else onDone();
  };
  const grid = { flexDirection: "row", flexWrap: "wrap", gap: 8 } as const;
  return (
    <>
      <View style={{ alignItems: "center" }}><CategoryIcon size={64} name={name || "?"} look={{ icon, color }} /></View>
      {!category ? <Field label="Name" value={name} onChangeText={setName} /> : null}
      <Labeled label="This counts as" hint="Needs are things you must pay for. Wants are nice to have. Savings are money you put away. Income is money you get.">
        <Chips wrap options={[...BUCKET_ORDER.map((b) => ({ value: b as string, label: bucketLabel(b) })), { value: "", label: "Income" }]} value={bucket} onChange={setBucket} />
      </Labeled>
      <Labeled label="Icon"><View style={grid}>
        {ICON_CHOICES.map((i) => (
          <Pressable key={i} accessibilityRole="button" accessibilityLabel={i} onPress={() => setIcon(i)} style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: icon === i ? tint(c.primary, 0.3) : c.muted }}>
            <Text style={{ fontSize: 20 }}>{i}</Text>
          </Pressable>
        ))}
      </View></Labeled>
      <Labeled label="Color"><View style={grid}>
        {COLOR_CHOICES.map((h) => (
          <Pressable key={h} accessibilityRole="button" accessibilityLabel={`Color ${h}`} onPress={() => setColor(h)} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: h, borderWidth: color === h ? 4 : 0, borderColor: c.foreground }} />
        ))}
      </View></Labeled>
      <Problem text={error} />
      <Button title="Save" onPress={save} />
      {category ? <Button title="Delete" variant="danger" onPress={() => confirm(`Delete "${category.name}"?`, "Its entries stay as they are.", "Delete", () => { change((db) => deleteCategory(db, category.id)); onDone(); })} /> : null}
    </>
  );
}
