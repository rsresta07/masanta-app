/** Add or edit one entry. Open it with /entry, /entry?id=12 to edit entry 12, or /entry?check=3 for a payment to check. */
import * as Haptics from "expo-haptics";
import { Stack } from "expo-router/stack";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { DateField } from "@/components/DateField";
import { AmountField } from "@/components/AmountField";
import { Button, Card, Chips, confirm, Field, Labeled, Problem, Screen, Select, Txt } from "@/components/ui";
import { localISO } from "@/core/bs";
import type { Entry, EntryInput, EntryKind, Frequency } from "@/core/types";
import { addChecked, asEntry, findToCheck, type ToCheck } from "@/data/captured";
import { addEntries, deleteEntry, getEntry, updateEntry } from "@/data/entries";
import { listGoals } from "@/data/goals";
import { addTag } from "@/data/planner";
import { addDue, addRepeating } from "@/data/repeats";
import { getDb } from "@/data/phoneDb";
import { getSetting, isCaptureOn, setSetting } from "@/data/schema";
import { BucketPicker } from "@/features/BucketPicker";
import { CategoryPicker } from "@/features/CategoryPicker";
import { formatMoney, normaliseCurrency } from "@/lib/currency";
import { formatNPR, parseAmount } from "@/lib/format";
import { SAVINGS_BUCKET } from "@/lib/money";
import { amountsHidden } from "@/lib/privacy";
import { monthForDate, planQuickLine } from "@/lib/quickEntry";
import { change, useData, useWorkspace } from "@/store";

/** What the person picks. "saving" is stored as an expense in the savings bucket, but is never called spending. */
type Type = EntryKind | "saving";
const TYPES: { value: Type; label: string }[] = [
  { value: "expense", label: "Spending" },
  { value: "income", label: "Income" },
  { value: "saving", label: "To a goal" },
  { value: "lent", label: "I lent" },
  { value: "borrowed", label: "I borrowed" },
  { value: "transfer", label: "Transfer" },
];
const REPEATS: { value: Frequency | ""; label: string }[] = [
  { value: "", label: "Just once" },
  { value: "weekly", label: "Every week" },
  { value: "monthly", label: "Every month" },
  { value: "quarterly", label: "Every 3 months" },
  { value: "yearly", label: "Every year" },
];
const EXPLAIN: Record<Type, string> = {
  expense: "Money you paid for something.",
  income: "Money you got, such as your salary.",
  saving: "Money you put aside. It counts as saved, not spent.",
  lent: "Money you gave someone who will give it back. Not counted as spending.",
  borrowed: "Money you got and will give back. Not counted as income.",
  transfer: "Money moved between your own accounts, such as from your bank to eSewa.",
};
const SAVE: Record<Type, string> = { expense: "Add spending", income: "Add income", saving: "Put into savings", lent: "Add money lent", borrowed: "Add money borrowed", transfer: "Move money" };

export default function EntryScreen() {
  const { id, type, check } = useLocalSearchParams<{ id?: string; type?: string; check?: string }>();
  const entry = useData((db) => (id ? getEntry(db, Number(id)) : null), [id]);
  const [payment] = useState(() => (check ? findToCheck(getDb(), Number(check)) : null)); // read once: saving takes it off the list
  const [quick, setQuick] = useState(false);
  if (id && !entry) return <Screen><Txt>That entry no longer exists.</Txt></Screen>;
  if (check && !payment) return <Screen><Txt>That payment was already dealt with.</Txt></Screen>;
  return (
    <Screen>
      <Stack.Screen options={{ title: entry ? "Edit entry" : "Add" }} />
      {!entry && !payment ? <Chips options={[{ value: 0, label: "Fill in a form" }, { value: 1, label: "Type one line" }]} value={quick ? 1 : 0} onChange={(v) => setQuick(v === 1)} /> : null}
      {quick ? <QuickLine /> : <EntryForm key={id ?? type ?? "new"} entry={entry} payment={payment} first={TYPES.find((t) => t.value === type)?.value} />}
    </Screen>
  );
}

/** Back to where the person came from. Opened from a widget there is no such page, so Home it is. */
const leave = (router: ReturnType<typeof useRouter>) => (router.canGoBack() ? router.back() : router.replace("/"));

const done = () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

function EntryForm({ entry, payment, first = "expense" }: { entry: Entry | null; payment: ToCheck | null; first?: Type }) {
  const from: EntryInput | null = entry ?? (payment && asEntry(payment)); // what the form starts with
  const router = useRouter();
  const { months, rates } = useWorkspace();
  const lastAccount = useData((db) => getSetting(db, "last-account"));
  const goals = useData(listGoals);
  const checked = useData(isCaptureOn);
  const back = !!entry && entry.amount < 0; // money given back
  const [type, setType] = useState<Type>(from ? (from.bucket === SAVINGS_BUCKET ? "saving" : from.kind) : first);
  const kind: EntryKind = type === "saving" ? "expense" : type;
  const loan = type === "lent" || type === "borrowed";
  const [goal, setGoal] = useState(entry?.goal ?? "");
  const [repeat, setRepeat] = useState<Frequency | "">("");
  const [otherSaving, setOtherSaving] = useState(type === "saving" && !!from && !goals.some((g) => g.name.toLowerCase() === from.category.toLowerCase()));
  const [amount, setAmount] = useState(from?.amount ? String(Math.abs(from.amount)) : "");
  const [category, setCategory] = useState(from?.category ?? "");
  const [bucket, setBucket] = useState(from?.bucket && from.bucket !== SAVINGS_BUCKET ? from.bucket : "Fundamentals");
  const [name, setName] = useState(from && from.name !== from.category ? from.name : "");
  const [note, setNote] = useState(entry?.note ?? "");
  const [date, setDate] = useState(from?.date ?? localISO(new Date()));
  const [accountPick, setAccount] = useState<string | null>(entry ? entry.account : from?.account || null);
  const [toPick, setTo] = useState(entry?.to_account ?? "");
  const [keepPick, setKeep] = useState(entry?.bucket === SAVINGS_BUCKET ? entry.to_account : ""); // "" is the same account
  const [error, setError] = useState("");

  const accounts = monthForDate(months, date, localISO(new Date()))?.accounts ?? [];
  const has = (a: string) => accounts.some((x) => x.account === a);
  const account = accountPick ?? (has(lastAccount) ? lastAccount : kind === "transfer" ? (accounts[0]?.account ?? "") : "");
  const to = toPick || (accounts.find((a) => a.account !== account)?.account ?? "");
  // Also when the goal is gone since, so that a change of the note loses nothing.
  const named = goals.some((g) => g.name.toLowerCase() === category.toLowerCase()) || (!!entry?.to_account && category === entry.category);
  const canKeep = type === "saving" && named && accounts.length > 0;
  const keep = canKeep && keepPick !== account ? keepPick : "";
  const options = accounts.map((a) => ({ value: a.account, label: `${a.account} (${formatMoney(a.amount, a.currency)})` }));
  const currency = kind === "transfer" ? normaliseCurrency(accounts.find((a) => a.account === account)?.currency) : "NPR";

  const save = () => {
    if (kind === "transfer" && !entry && accounts.length < 2) return setError("Add at least two accounts first, under More, Accounts.");
    const value = parseAmount(amount);
    const input: EntryInput = { kind, category, name, amount: back ? -value : value, date, account, to_account: type === "saving" ? keep : to, bucket: type === "saving" ? SAVINGS_BUCKET : bucket, note, goal: type === "transfer" || type === "saving" ? "" : goal };
    const problem = change((db) => {
      if (entry) return updateEntry(db, entry.id, input, rates);
      if (payment) return void addChecked(db, payment, [input], rates);
      if (repeat && !loan && !keep && type !== "transfer") addRepeating(db, input, repeat, rates);
      else addEntries(db, [input], rates);
      setSetting(db, "last-account", account);
      addDue(db, new Date()); // a first date in the past may already be due again
    });
    if (problem) return setError(problem);
    done();
    leave(router);
  };
  const remove = () =>
    confirm(`Delete "${entry!.name}"?`, entry!.linked ? "The month, account and goals are corrected too." : "", "Delete", () => {
      const problem = change((db) => deleteEntry(db, entry!.id, rates));
      if (problem) setError(problem);
      else leave(router);
    });

  return (
    <>
      {back ? (
        <Txt color="mutedText">{type === "borrowed" ? "Money you paid back" : "Money you got back"}</Txt>
      ) : (
        <Labeled label="What do you want to add?">
          <Chips wrap options={TYPES} value={type} onChange={(t) => { setType(t); setCategory(""); setGoal(""); setOtherSaving(false); setError(""); }} />
          <Txt kind="small">{EXPLAIN[type]}</Txt>
        </Labeled>
      )}
      {payment?.text && !amountsHidden() ? <Txt kind="small" color="mutedText">{payment.text}</Txt> : null}
      <Card>
        <AmountField label={`Amount (${currency})`} autoFocus={!from?.amount} value={amount} onChangeText={setAmount} big />
        {kind === "transfer" ? (
          <>
            <Select label="From this account" value={account} options={options} onChange={setAccount} />
            <Select label="To this account" value={to} options={options} onChange={setTo} />
          </>
        ) : loan ? (
          <>
            <Field label={type === "lent" ? "Lent to" : "Borrowed from"} placeholder="Name" value={name} onChangeText={setName} />
            <Txt kind="small" color="mutedText">{type === "lent" ? "It stays under Lent and borrowed until you get it back." : "It stays under Lent and borrowed until you pay it back."}</Txt>
          </>
        ) : type === "saving" ? (
          <>
            {goals.length ? (
              <Select
                label="Goal" placeholder="Choose a goal" value={otherSaving ? "" : category || null}
                options={[...goals.map((g) => ({ value: g.name, label: g.target_amount > 0 ? `${g.name} (${formatNPR(g.collected_total)} of ${formatNPR(g.target_amount)})` : g.name })), { value: "", label: "Other savings, no goal" }]}
                onChange={(g) => { setOtherSaving(!g); setCategory(g); }}
              />
            ) : (
              <>
                <Txt color="mutedText">You have no goals yet. Make one first, or name what you save for.</Txt>
                <Button small variant="secondary" title="Make a goal" onPress={() => router.replace("/goals")} />
              </>
            )}
            {otherSaving || !goals.length ? <CategoryPicker kind="expense" savingsOnly value={category} onPick={setCategory} /> : null}
          </>
        ) : (
          <CategoryPicker key={type} kind={type === "income" ? "income" : "expense"} spendingOnly value={category} onPick={(n, b) => { setCategory(n); if (b) setBucket(b); }} />
        )}
        {type === "expense" ? (
          <BucketPicker noSavings value={bucket} onChange={setBucket} />
        ) : null}
        {kind !== "transfer" ? <Select label={type === "saving" ? (back ? "Put it back in" : "Take it from") : (kind === "income" || kind === "borrowed") !== back ? "Which account did it go into?" : loan ? "Which account did it come from?" : "Which account did you pay from?"} value={account} options={[{ value: "", label: "No account" }, ...options]} onChange={setAccount} /> : null}
        {canKeep ? (
          <Select
            label={back ? "It was kept in" : "Keep it in"} value={keep}
            options={[{ value: "", label: account ? `Same account (${account})` : "No account" }, ...options.filter((o) => o.value !== account), ...(keep && !has(keep) ? [{ value: keep, label: keep }] : [])]}
            onChange={setKeep}
          />
        ) : null}
        {(goals.length || goal) && type !== "saving" && type !== "transfer" ? (
          <Select
            label={type === "income" || type === "borrowed" ? "Put it into a goal? (optional)" : "Pay with money from a goal? (optional)"} value={goal}
            options={[{ value: "", label: "No goal" }, ...goals.filter((g) => g.collected_total > 0 || g.name === goal || type === "income" || type === "borrowed").map((g) => ({ value: g.name, label: `${g.name} (${formatNPR(g.collected_total)})` }))]}
            onChange={setGoal}
          />
        ) : null}
        <DateField label="Date" value={date} onChange={setDate} />
        {!entry && !payment && !loan && !keep && type !== "transfer" ? (
          <>
            <Select label="Does it repeat?" value={repeat} options={REPEATS} onChange={setRepeat} />
            {repeat ? <Txt kind="small" color="mutedText">{checked ? "It waits under Payments to check" : "A new entry is added by itself"} each time it is due{repeat === "weekly" ? "" : ", on the same day of the month"}. Stop it under Bills and limits.</Txt> : null}
          </>
        ) : null}
        {loan ? null : <Field label="Title (optional)" value={name} onChangeText={setName} placeholder={category || (type === "expense" ? "Lunch" : undefined)} />}
        <Field label="Note (optional)" value={note} onChangeText={setNote} />
      </Card>
      {entry && !entry.linked ? <Txt kind="small" color="mutedText">This one is only on the list. It is not counted in the month, so changing it changes no totals.</Txt> : null}
      <Problem text={error} />
      <Button title={entry ? "Save changes" : SAVE[type]} onPress={save} />
      {entry ? <Button title="Delete" variant="danger" onPress={remove} /> : null}
    </>
  );
}

const EXAMPLES = [
  ["coffee 150 esewa", "Spending, paid from the account eSewa"],
  ["+salary 30000", "Income: start with +"],
  ["coffee 150 #fun", "#fund is a need, #fun is a want, #future is savings"],
  ["gift 500 #dashain", "Any other # is a tag, to add up one event"],
  ["mart 3000 = food 2000 + household", "One receipt, split into two categories"],
];

/** For fast typers: "coffee 150 #fun esewa". Works for today. */
function QuickLine() {
  const router = useRouter();
  const { months, looks, rates } = useWorkspace();
  const kept = useData((db) => JSON.parse(getSetting(db, "quick-lines") || "[]") as string[]);
  const [line, setLine] = useState("");
  const [error, setError] = useState("");

  const add = (text: string, keep: boolean) => {
    const today = localISO(new Date());
    const result = planQuickLine({ line: text, date: today, today, months, looks });
    if (!result.ok) return setError(result.message);
    const { entries, tag } = result.plan;
    const problem = change((db) => {
      addEntries(db, entries, rates);
      if (tag) addTag(db, tag);
      if (keep && !kept.includes(text.trim())) setSetting(db, "quick-lines", JSON.stringify([...kept, text.trim()].slice(-8)));
    });
    if (problem) return setError(problem);
    done();
    leave(router);
  };
  const forget = (t: string) => change((db) => setSetting(db, "quick-lines", JSON.stringify(kept.filter((x) => x !== t))));

  return (
    <Card>
      <Field autoFocus label="What was it, and how much?" placeholder="coffee 150 esewa" autoCapitalize="none" value={line} onChangeText={setLine} onSubmitEditing={() => add(line, false)} />
      <Txt kind="small" color="mutedText">
        Type what it was and how much, then the account if you like. It is added with today&apos;s date.
      </Txt>
      {EXAMPLES.map(([text, means]) => (
        <View key={text}>
          <Txt bold>{text}</Txt>
          <Txt kind="small" color="mutedText">{means}</Txt>
        </View>
      ))}
      <Problem text={error} />
      <Button title="Add" disabled={!line.trim()} onPress={() => add(line, false)} />
      <Button title="Add, and keep as a button here" variant="secondary" disabled={!line.trim()} onPress={() => add(line, true)} />
      {kept.map((t) => (
        <View key={t} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ flex: 1 }}><Button small variant="secondary" title={t} onPress={() => add(t, false)} /></View>
          <Button small variant="ghost" title="Remove" onPress={() => forget(t)} />
        </View>
      ))}
    </Card>
  );
}
