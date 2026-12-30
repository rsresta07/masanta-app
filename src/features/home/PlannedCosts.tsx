import { Plus, Trash2 } from "@/components/icons";
import { useState } from "react";
import { View } from "react-native";
import { DateField } from "@/components/DateField";
import { AmountField } from "@/components/AmountField";
import { Button, Card, CategoryIcon, confirm, Field, IconButton, Problem, Row, Select, Sheet, Txt } from "@/components/ui";
import { localISO, monthLabel, parseLabel } from "@/core/bs";
import type { BudgetMonth, PlannedCost } from "@/core/types";
import { addPlanned, deletePlanned, payPlanned } from "@/data/planned";
import { formatNPR, parseAmount } from "@/lib/format";
import { change, useWorkspace } from "@/store";
import { BucketPicker } from "../BucketPicker";
import { CategoryPicker } from "../CategoryPicker";

/** One-time costs nobody can guess from the past: trips, tax, weddings. They count in the prediction. Shows nothing without any: the first one is added as Upcoming in the entry form. */
export function PlannedCosts({ plans, month }: { plans: PlannedCost[]; month: BudgetMonth }) {
  const [adding, setAdding] = useState(false);
  const [paying, setPaying] = useState<PlannedCost | null>(null);
  if (!plans.length) return null;
  return (
    <Card title="Planned costs" note="One-time costs that are coming. They count in the forecast." right={<Button small variant="secondary" icon={Plus} title="Add" onPress={() => setAdding(true)} />}>
      {plans.map((p) => (
        <Row key={p.id}>
          <CategoryIcon name={p.category} />
          <View style={{ flex: 1 }}>
            <Txt lines={1}>{p.name}</Txt>
            <Txt kind="small" color={p.overdue ? "warning" : "mutedText"}>{formatNPR(p.amount)} · {p.overdue ? `${p.month} is over, not counted` : p.month}</Txt>
          </View>
          <Button small variant="secondary" title="I paid it" onPress={() => setPaying(p)} />
          <IconButton icon={Trash2} label={`Remove ${p.name}`} onPress={() => confirm(`Remove "${p.name}"?`, "It will no longer count in the prediction.", "Remove", () => change((db) => deletePlanned(db, p.id)))} />
        </Row>
      ))}
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a planned cost"><PlanForm month={month} onDone={() => setAdding(false)} /></Sheet>
      <Sheet open={!!paying} onClose={() => setPaying(null)} title={paying?.name ?? ""}>{paying ? <PayForm plan={paying} month={month} onDone={() => setPaying(null)} /> : null}</Sheet>
    </Card>
  );
}

function PlanForm({ month, onDone }: { month: BudgetMonth; onDone: () => void }) {
  const current = parseLabel(month.name)!;
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [bucket, setBucket] = useState("Fun Bucket");
  const [when, setWhen] = useState(current + 1);
  const [error, setError] = useState("");
  const save = () => {
    const problem = change((db, now) => addPlanned(db, { name, category, bucket, amount: parseAmount(amount), month: when }, now));
    if (problem) setError(problem);
    else onDone();
  };
  return (
    <>
      <Field label="What is it?" placeholder="Pokhara trip" value={name} onChangeText={setName} />
      <AmountField label="About how much (NPR)" value={amount} onChangeText={setAmount} />
      <Select label="Which month?" value={when} onChange={setWhen} options={Array.from({ length: 13 }, (_, i) => ({ value: current + i, label: monthLabel(current + i) }))} />
      <CategoryPicker kind="expense" spendingOnly value={category} onPick={(n, b) => { setCategory(n); if (b) setBucket(b); }} />
      <BucketPicker noSavings value={bucket} onChange={setBucket} />
      <Problem text={error} />
      <Button title="Add planned cost" onPress={save} />
    </>
  );
}

function PayForm({ plan, month, onDone }: { plan: PlannedCost; month: BudgetMonth; onDone: () => void }) {
  const { rates } = useWorkspace();
  const [amount, setAmount] = useState(String(plan.amount));
  const [date, setDate] = useState(localISO(new Date()));
  const [account, setAccount] = useState("");
  const [error, setError] = useState("");
  const save = () => {
    const problem = change((db) => payPlanned(db, plan.id, { amount: parseAmount(amount), date, account }, rates));
    if (problem) setError(problem);
    else onDone();
  };
  return (
    <>
      <Txt color="mutedText">Adds it to your spending. It won&apos;t be expected again.</Txt>
      <AmountField label="What it cost (NPR)" value={amount} onChangeText={setAmount} />
      <DateField label="Paid on" value={date} onChange={setDate} />
      <Select label="Which account did you pay from?" value={account} onChange={setAccount} options={[{ value: "", label: "No account" }, ...month.accounts.map((a) => ({ value: a.account, label: a.account }))]} />
      <Problem text={error} />
      <Button title="Mark as paid" onPress={save} />
    </>
  );
}
