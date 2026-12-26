import { Plus, Trash2 } from "@/components/icons";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { DateField } from "@/components/DateField";
import { AmountField } from "@/components/AmountField";
import { Between, Button, Card, Field, IconButton, Problem, Sheet, Txt } from "@/components/ui";
import { localISO } from "@/core/bs";
import { addTag, deleteTag, listTags, tagEntries } from "@/data/planner";
import { formatDay, formatNPR, parseAmount } from "@/lib/format";
import { change, useData } from "@/store";

/** Totals across categories: everything for #dashain or one trip. */
export function Tags() {
  const tags = useData(listTags);
  const [open, setOpen] = useState("");
  const [adding, setAdding] = useState(false);
  const entries = useData((db) => (open ? tagEntries(db, open) : []), [open]);
  return (
    <>
      <Card title="Tags" note="A tag is only a label. It does not add spending. Tap + to put a tag on an amount, or type #dashain when you add something in one line." right={<IconButton icon={Plus} label="Tag an amount" color="primary" onPress={() => setAdding(true)} />}>
        {tags.map((t) => (
          <Pressable key={t.tag} accessibilityRole="button" onPress={() => setOpen(t.tag)}>
            <Between style={{ minHeight: 48 }}>
              <View>
                <Txt bold>#{t.tag}</Txt>
                <Txt kind="small" color="mutedText">{t.count} {t.count === 1 ? "amount" : "amounts"}</Txt>
              </View>
              <Txt amount>{formatNPR(t.total)}</Txt>
            </Between>
          </Pressable>
        ))}
      </Card>
      <Sheet open={!!open && entries.length > 0} onClose={() => setOpen("")} title={`#${open}`}>
        {entries.map((e) => (
          <Between key={e.id}>
            <View style={{ flex: 1 }}>
              <Txt lines={1}>{e.note || e.category || "No note"}</Txt>
              <Txt kind="small" color="mutedText">{formatDay(e.date)}</Txt>
            </View>
            <Txt amount>{formatNPR(e.amount)}</Txt>
            <IconButton icon={Trash2} label="Remove from the tag" onPress={() => change((db) => deleteTag(db, e.id))} />
          </Between>
        ))}
      </Sheet>
      <Sheet open={adding} onClose={() => setAdding(false)} title="Put a tag on an amount"><TagForm onDone={() => setAdding(false)} /></Sheet>
    </>
  );
}

function TagForm({ onDone }: { onDone: () => void }) {
  const [tag, setTag] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(localISO(new Date()));
  const [error, setError] = useState("");
  const save = () => {
    const problem = change((db) => addTag(db, { tag, amount: parseAmount(amount), category: "", note, date }));
    if (problem) setError(problem);
    else onDone();
  };
  return (
    <>
      <Field label="Name of the tag" placeholder="dashain" autoCapitalize="none" value={tag} onChangeText={setTag} />
      <AmountField label="Amount (NPR)" value={amount} onChangeText={setAmount} />
      <Field label="Note (optional)" value={note} onChangeText={setNote} />
      <DateField label="Date" value={date} onChange={setDate} />
      <Problem text={error} />
      <Button title="Add" onPress={save} />
    </>
  );
}
