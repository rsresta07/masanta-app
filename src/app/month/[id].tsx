/** Edit a whole month by hand. The [id] in the file name is the month's number: /month/12. */
import { useLocalSearchParams, useRouter } from "expo-router";
import { Stack } from "expo-router/stack";
import { Plus, Trash2 } from "@/components/icons";
import { useState } from "react";
import { View } from "react-native";
import { AmountField, PadRow } from "@/components/AmountField";
import { Button, Card, Field, IconButton, Problem, Row, Screen, Select, Txt } from "@/components/ui";
import type { BudgetMonth } from "@/core/types";
import { syncCarryOver, updateMonth } from "@/data/months";
import { SPENDING_BUCKETS } from "@/lib/alerts";
import { bucketLabel, suggestBudget } from "@/lib/buckets";
import { currencyOptions } from "@/lib/currency";
import { formatNPR, parseAmount } from "@/lib/format";
import { SAVINGS_BUCKET, startedWith } from "@/lib/money";
import { change, useWorkspace } from "@/store";

export default function MonthScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { months } = useWorkspace();
  const month = months.find((m) => m.id === Number(id));
  if (!month) return <Screen><Txt>That month no longer exists.</Txt></Screen>;
  return <MonthForm key={`${month.id}:${month.starting_balance}`} month={month} />;
}

/** One editable line; amounts stay text while typing, so "12." is not turned into 12 mid-way. */
interface LineDraft {
  key: number;
  name: string;
  amount: string;
  /** Bucket of an expense, currency of an account. */
  extra: string;
}
let nextKey = 0;
const draft = (name: string, amount: number | string, extra = ""): LineDraft => ({ key: nextKey++, name, amount: String(amount), extra });

function MonthForm({ month: m }: { month: BudgetMonth }) {
  const router = useRouter();
  const { rates } = useWorkspace();
  const [start, setStart] = useState(String(startedWith(m)));
  const [income, setIncome] = useState(String(m.total_net_income));
  const [budget, setBudget] = useState(String(m.budget));
  const [needs, setNeeds] = useState(String(m.goal_fundamentals_pct));
  const [wants, setWants] = useState(String(m.goal_fun_pct));
  const [future, setFuture] = useState(String(m.goal_future_pct));
  const [incomes, setIncomes] = useState(() => m.incomes.map((i) => draft(i.source, i.amount)));
  const [expenses, setExpenses] = useState(() => m.expenses.filter((e) => e.bucket !== SAVINGS_BUCKET).map((e) => draft(e.category, e.amount, e.bucket)));
  const [savings, setSavings] = useState(() => m.expenses.filter((e) => e.bucket === SAVINGS_BUCKET).map((e) => draft(e.category, e.amount, SAVINGS_BUCKET)));
  const [accounts, setAccounts] = useState(() => m.accounts.map((a) => draft(a.account, a.amount, a.currency)));
  const [error, setError] = useState("");

  const value = (s: string) => (s.trim() === "" ? 0 : parseAmount(s));
  const suggestion = suggestBudget({
    ...m, set_aside_start: 0, starting_balance: value(start), total_net_income: incomes.length ? incomes.reduce((s, i) => s + (value(i.amount) || 0), 0) : value(income),
    goal_fundamentals_pct: value(needs), goal_fun_pct: value(wants), goal_future_pct: value(future),
  });

  const save = () => {
    const all = [start, income, budget, needs, wants, future, ...[...incomes, ...expenses, ...savings, ...accounts].map((l) => l.amount)];
    if (all.some((v) => Number.isNaN(value(v)))) return setError("One of the amounts is not a number.");
    const problem = change((db) =>
      updateMonth(db, m.id, {
        // Shown and typed without the savings accounts, stored with them.
        starting_balance: value(start) + m.set_aside_start, total_net_income: value(income), budget: value(budget),
        goal_fundamentals_pct: value(needs), goal_fun_pct: value(wants), goal_future_pct: value(future),
        incomes: incomes.map((l) => ({ source: l.name, amount: value(l.amount) })),
        expenses: [...expenses, ...savings].map((l) => ({ category: l.name, bucket: l.extra, amount: value(l.amount) })),
        accounts: accounts.map((l) => ({ account: l.name, amount: value(l.amount), currency: l.extra })),
      }),
    );
    if (problem) setError(problem);
    else router.back();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: m.name }} />
      <Card title="Money">
        <AmountField label="You started the month with" signed value={start} onChangeText={setStart} />
        <Button small variant="ghost" title="Use what was left last month" onPress={() => setError(change((db) => syncCarryOver(db, m.id)))} />
        {!incomes.length ? <AmountField label="All income this month" value={income} onChangeText={setIncome} /> : null}
        <AmountField label="The most you want to spend this month" value={budget} onChangeText={setBudget} />
        {suggestion > 0 ? <Button small variant="ghost" title={`Use the suggested ${formatNPR(suggestion)}`} onPress={() => setBudget(String(suggestion))} /> : null}
      </Card>
      <Card title="Needs, wants and savings" note="How you want to divide your money, in %. The three must add up to 100. For example 50, 30 and 20.">
        <PadRow>
          <Row style={{ alignItems: "flex-end" }}>
            <View style={{ flex: 1 }}><AmountField label="Needs %" value={needs} onChangeText={setNeeds} /></View>
            <View style={{ flex: 1 }}><AmountField label="Wants %" value={wants} onChangeText={setWants} /></View>
            <View style={{ flex: 1 }}><AmountField label="Savings %" value={future} onChangeText={setFuture} /></View>
          </Row>
        </PadRow>
      </Card>
      <Lines title="Income by source" hint="Salary" lines={incomes} onChange={setIncomes} />
      <Lines
        title="Spending" note="What you add with + is counted here by itself. Change a line only to correct it." hint="Groceries" lines={expenses} onChange={setExpenses}
        extra={{ initial: "Fundamentals", options: SPENDING_BUCKETS.map((b) => ({ value: b as string, label: bucketLabel(b) })) }}
      />
      <Lines title="Moved to savings" note="Not spending. Give it the name of a goal to count it for that goal." hint="Laptop" lines={savings} onChange={setSavings} newExtra={SAVINGS_BUCKET} />
      <Lines title="Accounts" hint="Bank" lines={accounts} onChange={setAccounts} extra={{ initial: "NPR", options: currencyOptions(rates).map((r) => ({ value: r, label: r })) }} />
      <Problem text={error} />
      <Button title="Save" onPress={save} />
    </Screen>
  );
}

function Lines({ title, note, hint, lines, onChange, extra, newExtra = extra?.initial }: {
  title: string;
  note?: string;
  hint: string;
  lines: LineDraft[];
  onChange: (l: LineDraft[]) => void;
  extra?: { initial: string; options: { value: string; label: string }[] };
  /** The bucket of a new line, when it is not a choice. */
  newExtra?: string;
}) {
  const set = (key: number, patch: Partial<LineDraft>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const amount = (l: LineDraft) => <AmountField signed name={`${l.name} amount`} value={l.amount} onChangeText={(v) => set(l.key, { amount: v })} />;
  return (
    <Card title={title} note={note} right={<IconButton icon={Plus} label={`Add to ${title}`} color="primary" onPress={() => onChange([...lines, draft("", "", newExtra)])} />}>
      {lines.map((l) => (
        <PadRow key={l.key}>
          <Row style={{ gap: 6 }}>
            <View style={{ flex: 5 }}><Field placeholder={hint} value={l.name} onChangeText={(name) => set(l.key, { name })} /></View>
            {extra ? null : <View style={{ flex: 4 }}>{amount(l)}</View>}
            <IconButton icon={Trash2} label={`Remove ${l.name}`} onPress={() => onChange(lines.filter((x) => x.key !== l.key))} />
          </Row>
          {/* Three fields do not fit side by side on a phone. */}
          {extra ? (
            <Row style={{ gap: 6, paddingRight: 50, paddingBottom: 8 }}>
              <View style={{ flex: 1 }}>{amount(l)}</View>
              <View style={{ flex: 1 }}><Select value={l.extra || extra.initial} options={extra.options} onChange={(v) => set(l.key, { extra: v })} /></View>
            </Row>
          ) : null}
        </PadRow>
      ))}
    </Card>
  );
}
