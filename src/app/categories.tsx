/** Categories: icon, color, and whether they are needs, wants or savings. */
import { Plus } from "@/components/icons";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Button, Card, CategoryIcon, Screen, Sheet, Txt } from "@/components/ui";
import type { CategoryLook } from "@/core/types";
import { CategoryForm } from "@/features/CategoryForm";
import { bucketLabel } from "@/lib/buckets";
import { useWorkspace } from "@/store";
import { useColors } from "@/theme";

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
        {edit ? <CategoryForm category={edit === "new" ? undefined : edit} onDone={() => setEdit(null)} /> : null}
      </Sheet>
    </Screen>
  );
}
