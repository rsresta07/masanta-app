/** Picks a category: a row to swipe for a quick choice, and a popup with all of them. New ones are made on a page of their own. */
import { useMemo, useState } from "react";
import { Keyboard, Pressable, View } from "react-native";
import { ChevronRight, Plus, Search } from "@/components/icons";
import { CategoryIcon, Chips, Field, FieldInside, Page, Sheet, Txt, useFieldBox } from "@/components/ui";
import { categoryOptions, sameSort, type CategoryOption } from "@/lib/look";
import { SAVINGS_BUCKET } from "@/lib/money";
import { find } from "@/lib/smart";
import { useWorkspace } from "@/store";
import { radius, space, tint, useColors } from "@/theme";
import { CategoryForm } from "./CategoryForm";

/** `onPick` gets the category's usual bucket; both are empty when it is taken off again. */
export function CategoryPicker({ kind, value, onPick, spendingOnly, savingsOnly }: { kind: "expense" | "income"; value: string; onPick: (name: string, bucket: string) => void; spendingOnly?: boolean; savingsOnly?: boolean }) {
  const field = useFieldBox();
  const c = useColors();
  const { looks, months } = useWorkspace();
  const options = useMemo(
    () => categoryOptions(kind, looks, months).filter((o) => (o.bucket === SAVINGS_BUCKET ? !spendingOnly : !savingsOnly)),
    [kind, looks, months, spendingOnly, savingsOnly],
  );
  const chosen = options.find((o) => o.name.toLowerCase() === value.trim().toLowerCase());
  const name = chosen?.name ?? value.trim(); // one that was deleted since still shows
  const [open, setOpen] = useState(false);
  const pick = (o: CategoryOption) => {
    setOpen(false);
    onPick(o.name, o.bucket);
  };
  return (
    <View style={{ gap: space.sm }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={name ? `Category: ${name}. Change it` : "Choose or make a category"}
        onPress={() => { Keyboard.dismiss(); setOpen(true); }}
        style={({ pressed }) => field.box(open, pressed)}
      >
        {name ? <CategoryIcon square name={name} size={34} /> : null}
        <FieldInside label="Category" on={open} right={<ChevronRight size={18} color={c.mutedText} />}>
          <Txt kind="value" lines={1} color={name ? "foreground" : "mutedText"}>{name || "Choose or make one"}</Txt>
        </FieldInside>
      </Pressable>
      {options.length ? (
        <Chips
          options={options.map((o) => ({ value: o.name, label: o.name, icon: <View style={{ borderRadius: 13, marginLeft: -6, backgroundColor: c.card }}><CategoryIcon name={o.name} size={26} /></View> }))}
          value={chosen?.name ?? null}
          onChange={(n) => {
            const o = options.find((x) => x.name === n);
            if (!o || o === chosen) onPick("", "");
            else pick(o);
          }}
        />
      ) : null}
      <AllCategories open={open} options={options} chosen={name} buckets={kind === "income" ? [""] : savingsOnly ? [SAVINGS_BUCKET] : spendingOnly ? ["Fundamentals", "Fun Bucket"] : undefined} onPick={pick} onClose={() => setOpen(false)} />
    </View>
  );
}

function AllCategories({ open, options, chosen, buckets, onPick, onClose }: { open: boolean; options: CategoryOption[]; chosen: string; buckets?: string[]; onPick: (o: CategoryOption) => void; onClose: () => void }) {
  const c = useColors();
  const [text, setText] = useState("");
  const [making, setMaking] = useState(false);
  const close = () => {
    setText("");
    setMaking(false);
    onClose();
  };
  const take = (o: CategoryOption) => {
    onPick(o);
    close();
  };
  const found = find(text, options, (o) => o.name);
  const like = found.length ? undefined : sameSort(text, options);
  const shown = !text.trim() ? options : like ? [like] : found;
  const isNew = !!text.trim() && !found.some((o) => o.name.toLowerCase() === text.trim().toLowerCase());
  if (making) {
    return (
      <Page title="New category" onBack={() => setMaking(false)}>
        <CategoryForm name={text.trim()} buckets={buckets} onDone={(saved) => (saved ? take(saved) : setMaking(false))} />
      </Page>
    );
  }
  const tile = { width: "25%", alignItems: "center", gap: space.xs, paddingVertical: space.sm, paddingHorizontal: 2, borderRadius: radius.input } as const;
  return (
    <Sheet open={open} onClose={close} title="Select category">
      <Field icon={Search} accessibilityLabel="Search categories" placeholder="Search" autoComplete="off" value={text} onChangeText={setText} />
      {shown.length ? null : <Txt color="mutedText">No category fits. You can make it a new one.</Txt>}
      <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: space.xs }}>
        {shown.map((o) => {
          const on = o.name === chosen;
          return (
            <Pressable key={o.name} accessibilityRole="button" accessibilityLabel={o.name} accessibilityState={{ selected: on }} onPress={() => take(o)} style={({ pressed }) => [tile, (on || pressed) && { backgroundColor: on ? tint(c.primary, 0.15) : c.muted }]}>
              <CategoryIcon square name={o.name} size={TILE} />
              <Txt kind="small" bold={on} lines={1}>{o.name}</Txt>
            </Pressable>
          );
        })}
        <Pressable accessibilityRole="button" accessibilityLabel={isNew ? `New category "${text.trim()}"` : "New category"} onPress={() => { Keyboard.dismiss(); setMaking(true); }} style={({ pressed }) => [tile, pressed && { backgroundColor: c.muted }]}>
          <View style={{ width: TILE, height: TILE, borderRadius: TILE * 0.28, borderWidth: 1.5, borderColor: c.input, alignItems: "center", justifyContent: "center" }}><Plus size={20} color={c.primary} /></View>
          <Txt kind="small" color="primary" lines={1}>{isNew ? `Add "${text.trim()}"` : "New"}</Txt>
        </Pressable>
      </View>
    </Sheet>
  );
}

const TILE = 48;
