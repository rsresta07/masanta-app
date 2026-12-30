/** Things that repeat, and limits per category. */
import { Plus, Trash2 } from "@/components/icons";
import { useState } from "react";
import { View } from "react-native";
import { AmountField } from "@/components/AmountField";
import { DateField } from "@/components/DateField";
import { Bar, Between, Button, Card, Chips, confirm, Field, IconButton, Labeled, Problem, Row, Screen, Select, Sheet, Toggle, Txt } from "@/components/ui";
import { calendar, localISO, monthNames } from "@/core/bs";
import type { Frequency } from "@/core/types";
import { addRule, deleteAllowance, deleteRule, listAllowances, loadRules, monthlyCost, nextDue, saveAllowance } from "@/data/recurring";
import { BucketPicker } from "@/features/BucketPicker";
import { CategoryPicker } from "@/features/CategoryPicker";
import { CustomRepeat, FIRST_DRAFT, readDraft } from "@/features/CustomRepeat";
import { isCaptureOn } from "@/data/schema";
import { formatNPR, formatShortDate, parseAmount } from "@/lib/format";
import { repeatLabel } from "@/lib/repeat";
import { change, useData } from "@/store";
import { useColors } from "@/theme";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const OFTEN: { value: Frequency; label: string }[] = [
  { value: "monthly", label: "Monthly" },
  { value: "weekly", label: "Weekly" },
  { value: "quarterly", label: "Every 3 months" },
  { value: "yearly", label: "Yearly" },
  { value: "custom", label: "Custom" },
];

export default function Bills() {
  const c = useColors();
  const rules = useData((db, now) => loadRules(db).map((r) => ({ ...r, next: nextDue(r, now), monthly: monthlyCost(r) })).sort((a, b) => (a.next < b.next ? -1 : 1)));
  const limits = useData(listAllowances);
  const [sheet, setSheet] = useState<"rule" | "limit" | null>(null);
  const total = (kind: string) => rules.filter((r) => r.kind === kind).reduce((s, r) => s + r.monthly, 0);
  return (
    <Screen>
      <Card title="Bills and income that repeat" note={rules.length ? `Each month about ${[total("expense") && `${formatNPR(total("expense"))} in bills`, total("income") && `${formatNPR(total("income"))} in income`].filter(Boolean).join(" and ")}` : "Rent, salary and subscriptions are added to every new month for you. Tap + to add one."} right={<IconButton icon={Plus} label="Add a bill or income" color="primary" onPress={() => setSheet("rule")} />}>
        {rules.map((r) => (
          <Row key={r.id}>
            <View style={{ flex: 1 }}>
              <Txt lines={1}>{r.name}</Txt>
              <Txt kind="small" color="mutedText">{r.last_day ? "Entry added on the day · " : ""}{repeatLabel(r)}{r.next ? ` · next ${formatShortDate(r.next)}` : ""}</Txt>
            </View>
            <Txt amount color={r.kind === "income" ? "primary" : "destructive"}>{r.kind === "income" ? "+" : "-"}{formatNPR(r.amount)}</Txt>
            <IconButton icon={Trash2} label={`Remove ${r.name}`} onPress={() => confirm(`Remove "${r.name}"?`, r.last_day ? "Entries already added stay. No new ones are made." : "Months it was already added to stay as they are.", "Remove", () => change((db) => deleteRule(db, r.id)))} />
          </Row>
        ))}
      </Card>
      <Card title="Monthly limits" note={limits.length ? "The most you want to spend on a category each month." : "The most you want to spend on a category each month. Tap + to add one."} right={<IconButton icon={Plus} label="Add a limit" color="primary" onPress={() => setSheet("limit")} />}>
        {limits.map((a) => (
          <View key={a.category} style={{ gap: 6 }}>
            <Between>
              <View style={{ flex: 1 }}>
                <Txt lines={1}>{a.category}</Txt>
                <Txt kind="small" color={a.remaining < 0 ? "destructive" : "mutedText"}>
                  {a.remaining < 0 ? `${formatNPR(-a.remaining)} over` : `${formatNPR(a.remaining)} left`} of {formatNPR(a.available)}
                  {a.carry_in > 0 ? ` (${formatNPR(a.carry_in)} carried over)` : ""}
                </Txt>
              </View>
              <IconButton icon={Trash2} label={`Remove the ${a.category} limit`} onPress={() => confirm(`Remove the ${a.category} limit?`, "", "Remove", () => change((db) => deleteAllowance(db, a.category)))} />
            </Between>
            <Bar value={a.spent} max={a.available} color={a.remaining < 0 ? c.destructive : c.primary} />
          </View>
        ))}
      </Card>
      <Sheet open={sheet === "rule"} onClose={() => setSheet(null)} title="Add a bill or income"><RuleForm onDone={() => setSheet(null)} /></Sheet>
      <Sheet open={sheet === "limit"} onClose={() => setSheet(null)} title="Add a limit"><LimitForm onDone={() => setSheet(null)} /></Sheet>
    </Screen>
  );
}

function RuleForm({ onDone }: { onDone: () => void }) {
  const checked = useData(isCaptureOn);
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [bucket, setBucket] = useState("Fundamentals");
  const [frequency, setFrequency] = useState<Frequency>("monthly");
  const [day, setDay] = useState("1");
  const [weekday, setWeekday] = useState(0);
  const [month, setMonth] = useState(1);
  const [custom, setCustom] = useState(FIRST_DRAFT);
  const [first, setFirst] = useState(localISO(new Date()));
  const [error, setError] = useState("");
  const save = () => {
    const problem = change((db, now) =>
      addRule(db, { kind, name, amount: parseAmount(amount), bucket, frequency, due_day: frequency === "weekly" ? weekday : Math.round(parseAmount(day)) || 1, due_month: month, ...(frequency === "custom" ? { ...readDraft(custom), starts_on: first } : {}) }, now),
    );
    if (problem) setError(problem);
    else onDone();
  };
  return (
    <>
      <Labeled label="Do you pay it or get it?"><Chips options={[{ value: "expense", label: "Bill I pay" }, { value: "income", label: "Income I get" }]} value={kind} onChange={setKind} /></Labeled>
      <Field label="Name" placeholder={kind === "income" ? "Salary" : "Rent"} value={name} onChangeText={setName} />
      <AmountField label="Amount (NPR)" value={amount} onChangeText={setAmount} />
      {kind === "expense" ? <BucketPicker value={bucket} onChange={setBucket} /> : null}
      <Select label="How often?" value={frequency} options={OFTEN} onChange={setFrequency} />
      {frequency === "custom" ? (
        <>
          <CustomRepeat value={custom} onChange={setCustom} />
          <DateField label="First time" value={first} onChange={setFirst} />
        </>
      ) : frequency === "weekly" ? (
        <Select label="On which day?" value={weekday} options={WEEKDAYS.map((label, value) => ({ value, label }))} onChange={setWeekday} />
      ) : (
        <AmountField label={calendar() === "nepali" ? "On which day of the Nepali month?" : "On which day of the month?"} value={day} onChangeText={setDay} />
      )}
      {frequency === "quarterly" || frequency === "yearly" ? <Select label="First month" value={month} options={monthNames().map((label, i) => ({ value: i + 1, label }))} onChange={setMonth} /> : null}
      <Txt kind="small" color="mutedText">{checked ? "On each day it is due, it waits under Payments to check, so it is not counted twice." : "It is added to this month now, and to every new month it is due in."}</Txt>
      <Problem text={error} />
      <Button title={kind === "income" ? "Add income" : "Add bill"} onPress={save} />
    </>
  );
}

function LimitForm({ onDone }: { onDone: () => void }) {
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [rollover, setRollover] = useState(false);
  const [error, setError] = useState("");
  const save = () => {
    const problem = change((db, now) => saveAllowance(db, { category, amount: parseAmount(amount), rollover }, now));
    if (problem) setError(problem);
    else onDone();
  };
  return (
    <>
      <CategoryPicker kind="expense" spendingOnly value={category} onPick={setCategory} />
      <AmountField label="Most to spend each month (NPR)" value={amount} onChangeText={setAmount} />
      <Toggle label="Add what is left over to next month's limit" value={rollover} onChange={setRollover} />
      <Problem text={error} />
      <Button title="Add limit" onPress={save} />
    </>
  );
}
