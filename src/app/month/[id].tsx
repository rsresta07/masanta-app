/**
 * Edit a month. The [id] in the file name is the month's number: /month/12.
 * On top the budget, which is what people come for; the figures that fill in by themselves wait folded under it.
 */
import { useLocalSearchParams, useRouter } from "expo-router";
import { Stack } from "expo-router/stack";
import { ChevronRight, Coins, Landmark, Plus, Receipt, Target, type LucideIcon } from "@/components/icons";
import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { AmountField, PadRow } from "@/components/AmountField";
import { Button, Card, CategoryIcon, Chips, Fact, Field, FoldRow, Labeled, Line, Problem, Row, Screen, Select, Sheet, Txt } from "@/components/ui";
import type { BudgetMonth } from "@/core/types";
import { leftBefore, updateMonth } from "@/data/months";
import { getDb } from "@/data/phoneDb";
import { SPENDING_BUCKETS } from "@/lib/alerts";
import { bucketLabel, bucketTargets, suggestBudget } from "@/lib/buckets";
import { currencyOptions, formatMoney } from "@/lib/currency";
import { formatNPR, parseAmount } from "@/lib/format";
import { SAVINGS_BUCKET, startedWith } from "@/lib/money";
import { change, errorText, useWorkspace } from "@/store";
import { space, useColors } from "@/theme";

export default function MonthScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { months } = useWorkspace();
  const month = months.find((m) => m.id === Number(id));
  if (!month) return <Screen><Txt>That month no longer exists.</Txt></Screen>;
  return <MonthForm key={month.id} month={month} />;
}

/** One line of the month, such as a category and what was spent on it. */
interface LineDraft {
  key: number;
  name: string;
  amount: number;
  /** Bucket of an expense, currency of an account. */
  extra: string;
}
let nextKey = 0;
const draft = (name: string, amount: number, extra = ""): LineDraft => ({ key: nextKey++, name, amount, extra });

/** Needs, wants and savings in %. */
const SPLITS = ["50/30/20", "60/20/20", "70/20/10"];
const value = (s: string) => (s.trim() === "" ? 0 : parseAmount(s));
const total = (lines: LineDraft[]) => lines.reduce((s, l) => s + l.amount, 0);
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

type Part = "start" | "income" | "spending" | "savings" | "accounts";

function MonthForm({ month: m }: { month: BudgetMonth }) {
  const router = useRouter();
  const { rates } = useWorkspace();
  const [start, setStart] = useState(String(startedWith(m)));
  const [income, setIncome] = useState(String(m.total_net_income));
  const [budget, setBudget] = useState(String(m.budget));
  const [needs, setNeeds] = useState(String(m.goal_fundamentals_pct));
  const [wants, setWants] = useState(String(m.goal_fun_pct));
  const [future, setFuture] = useState(String(m.goal_future_pct));
  const split = [needs, wants, future].join("/");
  const [own, setOwn] = useState(!SPLITS.includes(split)); // typing the three parts
  const [incomes, setIncomes] = useState(() => m.incomes.map((i) => draft(i.source, i.amount)));
  const [expenses, setExpenses] = useState(() => m.expenses.filter((e) => e.bucket !== SAVINGS_BUCKET).map((e) => draft(e.category, e.amount, e.bucket)));
  const [savings, setSavings] = useState(() => m.expenses.filter((e) => e.bucket === SAVINGS_BUCKET).map((e) => draft(e.category, e.amount, SAVINGS_BUCKET)));
  const [accounts, setAccounts] = useState(() => m.accounts.map((a) => draft(a.account, a.amount, a.currency)));
  const [open, setOpen] = useState<Part[]>([]); // each folds by itself, so nothing moves under the finger
  const [startError, setStartError] = useState("");
  const [error, setError] = useState("");

  const typed = [start, income, budget, needs, wants, future];
  const broken = typed.some((v) => Number.isNaN(value(v)));
  const parts = value(needs) + value(wants) + value(future);
  const likeThis = {
    ...m, set_aside_start: 0, starting_balance: value(start) || 0, total_net_income: incomes.length ? total(incomes) : value(income) || 0, budget: value(budget) || 0,
    goal_fundamentals_pct: value(needs) || 0, goal_fun_pct: value(wants) || 0, goal_future_pct: value(future) || 0,
  };
  const suggestion = suggestBudget(likeThis);
  const pickSplit = (s: string) => {
    setOwn(s === "");
    if (!s) return;
    const [a, b, c] = s.split("/");
    setNeeds(a);
    setWants(b);
    setFuture(c);
  };
  const carryOver = () => {
    try {
      // Shown without the savings accounts, like the field itself.
      setStart(String(Math.round((leftBefore(getDb(), m.id) - m.set_aside_start) * 100) / 100));
      setStartError("");
    } catch (e) {
      setStartError(errorText(e));
    }
  };

  const save = () => {
    if (broken) return setError("One of the amounts is not a number.");
    const problem = change((db) =>
      updateMonth(db, m.id, {
        // Shown and typed without the savings accounts, stored with them.
        starting_balance: value(start) + m.set_aside_start, total_net_income: value(income), budget: value(budget),
        goal_fundamentals_pct: value(needs), goal_fun_pct: value(wants), goal_future_pct: value(future),
        incomes: incomes.map((l) => ({ source: l.name, amount: l.amount })),
        expenses: [...expenses, ...savings].map((l) => ({ category: l.name, bucket: l.extra, amount: l.amount })),
        accounts: accounts.map((l) => ({ account: l.name, amount: l.amount, currency: l.extra })),
      }),
    );
    if (problem) setError(problem);
    else router.back();
  };

  const fold = (part: Part, icon: LucideIcon, label: string, hint: string, body: ReactNode) => (
    <FoldRow icon={icon} label={label} hint={hint} open={open.includes(part)} onPress={() => setOpen((all) => (all.includes(part) ? all.filter((p) => p !== part) : [...all, part]))}>{body}</FoldRow>
  );
  return (
    <Screen>
      <Stack.Screen options={{ title: `Edit ${m.name}` }} />
      <Card title="Budget">
        <AmountField label="The most you want to spend" value={budget} onChangeText={setBudget} />
        {suggestion > 0 && suggestion !== value(budget) ? (
          <View style={{ alignItems: "flex-start" }}><Button small variant="secondary" title={`Use the suggested ${formatNPR(suggestion)}`} onPress={() => setBudget(String(suggestion))} /></View>
        ) : null}
      </Card>
      <Card title="How to divide it" note="Needs, wants and savings, in %">
        <Chips wrap value={own ? "" : split} onChange={pickSplit} options={[...SPLITS.map((s) => ({ value: s, label: s.replaceAll("/", " / ") })), { value: "", label: "My own" }]} />
        {own ? (
          <PadRow>
            <Row style={{ alignItems: "flex-end", gap: space.sm }}>
              <View style={{ flex: 1 }}><AmountField label="Needs %" value={needs} onChangeText={setNeeds} /></View>
              <View style={{ flex: 1 }}><AmountField label="Wants %" value={wants} onChangeText={setWants} /></View>
              <View style={{ flex: 1 }}><AmountField label="Savings %" value={future} onChangeText={setFuture} /></View>
            </Row>
          </PadRow>
        ) : null}
        {Math.abs(parts - 100) > 0.01 ? (
          <Problem text={Number.isNaN(parts) ? "One of them is not a number." : `Together they are ${Math.round(parts * 100) / 100}%. They must add up to 100%.`} />
        ) : (
          bucketTargets(likeThis).map((t) => <Fact key={t.bucket} label={bucketLabel(t.bucket)} value={t.basis === "budget" && !likeThis.budget ? `${t.pct}%` : formatNPR(Math.round(t.target))} />)
        )}
      </Card>
      <Card title="Correct the month" note="What you add with + fills these in by itself. Change one only when it is wrong." style={{ gap: space.xs }}>
        {fold("start", Coins, "Started with", formatNPR(value(start) || 0), (
          <>
            <AmountField label="You started the month with" signed value={start} onChangeText={setStart} />
            <View style={{ alignItems: "flex-start" }}><Button small variant="secondary" title="Use what was left last month" onPress={carryOver} /></View>
            <Problem text={startError} />
          </>
        ))}
        {fold("income", Plus, "Income", `${formatNPR(likeThis.total_net_income)}${incomes.length ? `, from ${count(incomes.length, "source", "sources")}` : ""}`, (
          <>
            {incomes.length ? null : <AmountField label="All income this month" value={income} onChangeText={setIncome} />}
            <Lines what="income" hint="Salary" lines={incomes} onChange={setIncomes} />
          </>
        ))}
        {fold("spending", Receipt, "Spending", `${formatNPR(total(expenses))}, in ${count(expenses.length, "category", "categories")}`, (
          <Lines what="category" hint="Groceries" lines={expenses} onChange={setExpenses} icons extra={{ label: "This counts as", initial: "Fundamentals", options: SPENDING_BUCKETS.map((b) => ({ value: b as string, label: bucketLabel(b) })) }} />
        ))}
        {fold("savings", Target, "Moved to savings", formatNPR(total(savings)), (
          <>
            <Txt kind="small" color="mutedText">Not spending. Give a line the name of a goal to count it for that goal.</Txt>
            <Lines what="savings" hint="Laptop" lines={savings} onChange={setSavings} icons signed newExtra={SAVINGS_BUCKET} />
          </>
        ))}
        {fold("accounts", Landmark, "Account balances", count(accounts.length, "account", "accounts"), (
          <Lines what="account" hint="Bank" lines={accounts} onChange={setAccounts} money signed extra={{ label: "Currency", initial: "NPR", options: currencyOptions(rates).map((r) => ({ value: r, label: r })) }} />
        ))}
      </Card>
      <Problem text={error} />
      <Button title="Save" onPress={save} />
    </Screen>
  );
}

interface LinesProps {
  /** One line, in a word: "Add income". */
  what: string;
  hint: string;
  lines: LineDraft[];
  onChange: (l: LineDraft[]) => void;
  /** A category icon in front of each line. */
  icons?: boolean;
  /** `extra` is the currency of the amount. */
  money?: boolean;
  /** May be below 0. */
  signed?: boolean;
  extra?: { label: string; initial: string; options: { value: string; label: string }[] };
  /** The bucket of a new line, when it is not a choice. */
  newExtra?: string;
}

/** The lines to read; a tap on one opens it to change or remove. Nothing is kept until Save on the page. */
function Lines({ what, hint, lines, onChange, icons, money, signed, extra, newExtra = extra?.initial }: LinesProps) {
  const c = useColors();
  const [edit, setEdit] = useState<LineDraft | null>(null);
  const isNew = !!edit && !lines.some((l) => l.key === edit.key);
  const close = () => setEdit(null);
  return (
    <View>
      {lines.map((l) => (
        <View key={l.key}>
          <Line />
          <Pressable accessibilityRole="button" accessibilityHint="Change or remove it" onPress={() => setEdit(l)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 56, opacity: pressed ? 0.6 : 1 })}>
            {icons ? <CategoryIcon name={l.name} size={36} /> : null}
            <View style={{ flex: 1 }}>
              <Txt lines={1}>{l.name}</Txt>
              {extra && !money ? <Txt kind="small" color="mutedText">{extra.options.find((o) => o.value === l.extra)?.label ?? ""}</Txt> : null}
            </View>
            <Txt amount>{money ? formatMoney(l.amount, l.extra) : formatNPR(l.amount)}</Txt>
            <ChevronRight size={16} color={c.mutedText} />
          </Pressable>
        </View>
      ))}
      <View style={{ alignItems: "flex-start", paddingTop: space.sm }}>
        <Button small variant="secondary" icon={Plus} title={`Add ${what}`} onPress={() => setEdit(draft("", 0, newExtra))} />
      </View>
      <Sheet open={!!edit} onClose={close} title={edit ? (isNew ? `Add ${what}` : edit.name) : ""}>
        {edit ? (
          <LineForm
            key={edit.key} line={edit} isNew={isNew} hint={hint} signed={signed} extra={extra}
            onDone={(l) => { onChange(isNew ? [...lines, l] : lines.map((x) => (x.key === l.key ? l : x))); close(); }}
            onRemove={() => { onChange(lines.filter((x) => x.key !== edit.key)); close(); }}
          />
        ) : null}
      </Sheet>
    </View>
  );
}

function LineForm({ line, isNew, hint, signed, extra, onDone, onRemove }: { line: LineDraft; isNew: boolean; hint: string; signed?: boolean; extra?: LinesProps["extra"]; onDone: (l: LineDraft) => void; onRemove: () => void }) {
  const [name, setName] = useState(line.name);
  const [amount, setAmount] = useState(isNew ? "" : String(line.amount));
  const [kind, setKind] = useState(line.extra);
  const [error, setError] = useState("");
  const done = () => {
    if (!name.trim()) return setError("Give it a name.");
    if (Number.isNaN(value(amount))) return setError("The amount is not a number.");
    if (value(amount) < 0 && !signed) return setError("The amount can't be below 0.");
    onDone({ ...line, name: name.trim(), amount: value(amount), extra: kind });
  };
  return (
    <>
      <Field label="Name" placeholder={hint} value={name} onChangeText={setName} />
      <AmountField label="Amount" signed={signed} value={amount} onChangeText={setAmount} />
      {extra ? (
        extra.options.length < 4
          ? <Labeled label={extra.label}><Chips options={extra.options} value={kind} onChange={setKind} /></Labeled>
          : <Select label={extra.label} value={kind} options={extra.options} onChange={setKind} />
      ) : null}
      <Problem text={error} />
      <Button title="Done" onPress={done} />
      {isNew ? null : <Button title="Remove" variant="ghost" onPress={onRemove} />}
    </>
  );
}
