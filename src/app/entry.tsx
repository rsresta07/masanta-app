/** Add or edit one entry. Open it with /entry, /entry?id=12 to edit entry 12, or /entry?check=3 for a payment to check. */
import * as Haptics from "expo-haptics";
import { Stack } from "expo-router/stack";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { DateField } from "@/components/DateField";
import { AmountButton, AmountSheet } from "@/components/AmountField";
import { TimeField } from "@/components/TimeField";
import { Button, Card, Chips, confirm, Field, Labeled, PlainFields, Problem, Screen, Tabs, Txt } from "@/components/ui";
import { localISO, monthLabel } from "@/core/bs";
import { useLock } from "@/lock";
import { pickCurrentMonth, type AccountBalance, type Entry, type EntryInput, type EntryKind, type Frequency } from "@/core/types";
import { addChecked, asEntry, findToCheck, type ToCheck } from "@/data/captured";
import { addEntries, deleteEntry, getEntry, listLoans, listTitles, updateEntry } from "@/data/entries";
import { listGoals } from "@/data/goals";
import { currentMonth } from "@/data/months";
import { addPlanned } from "@/data/planned";
import { addTag } from "@/data/planner";
import { addDue, addRepeating } from "@/data/repeats";
import { getDb } from "@/data/phoneDb";
import { getSetting, isCaptureOn, setSetting } from "@/data/schema";
import { AccountStrip } from "@/features/AccountStrip";
import { BucketPicker } from "@/features/BucketPicker";
import { CategoryPicker } from "@/features/CategoryPicker";
import { CustomRepeat, FIRST_DRAFT, readDraft } from "@/features/CustomRepeat";
import { SETTLE, SettleSheet } from "@/features/SettleLoan";
import { TitleField } from "@/features/TitleField";
import { accountDetail, normaliseCurrency, usualAccount } from "@/lib/currency";
import { clockOf, formatNPR, parseAmount } from "@/lib/format";
import { categoryOptions } from "@/lib/look";
import { SAVINGS_BUCKET } from "@/lib/money";
import { amountsHidden } from "@/lib/privacy";
import { monthForDate, planQuickLine, type QuickLinePlan, type QuickPick } from "@/lib/quickEntry";
import { matchTitle, suggestionsFor, type Suggestion } from "@/lib/titles";
import { change, useData, useWorkspace } from "@/store";

/** What the person picks. "saving" is stored as an expense in the savings bucket, but is never called spending. */
type Type = EntryKind | "saving";
const TYPES: Type[] = ["expense", "income", "saving", "lent", "borrowed", "transfer"];

/** The bar on top. Every type is on one of the three. */
type Tab = "expense" | "income" | "transfer";
const TABS: { value: Tab; label: string }[] = [
  { value: "expense", label: "Spending" },
  { value: "income", label: "Income" },
  { value: "transfer", label: "Transfer" },
];
const TAB_OF: Record<Type, Tab> = { expense: "expense", lent: "expense", income: "income", borrowed: "income", transfer: "transfer", saving: "transfer" };

/** Spending or income that is not simply added once, now. */
type Way = "default" | "upcoming" | "subscription" | "repeats";
const OFTEN: { value: Frequency; label: string }[] = [
  { value: "weekly", label: "Every week" },
  { value: "monthly", label: "Every month" },
  { value: "quarterly", label: "Every 3 months" },
  { value: "yearly", label: "Every year" },
  { value: "custom", label: "Custom" },
];
const EXPLAIN: Record<Exclude<Type, "expense" | "income"> | Exclude<Way, "default">, string> = {
  lent: "Money you gave someone who will give it back. Not counted as spending.",
  borrowed: "Money you got and will give back. Not counted as income.",
  transfer: "Money moved between your own accounts, or into a goal.",
  saving: "Money you put aside. It counts as saved, not spent.",
  upcoming: "A one-time cost you will pay later, such as a trip or tax. It counts in the forecast, and waits on Home until you tap \"I paid it\".",
  subscription: "Something you pay again and again, such as Netflix or the internet.",
  repeats: "The same amount again and again, such as rent or a salary.",
};
const SAVE: Record<Type, string> = { expense: "Add spending", income: "Add income", saving: "Put into savings", lent: "Add money lent", borrowed: "Add money borrowed", transfer: "Move money" };
const OTHER_SAVING = "\u0000other"; // no goal can be called this

export default function EntryScreen() {
  const { id, type, check } = useLocalSearchParams<{ id?: string; type?: string; check?: string }>();
  const entry = useData((db) => (id ? getEntry(db, Number(id)) : null), [id]);
  const [payment] = useState(() => (check ? findToCheck(getDb(), Number(check)) : null)); // read once: saving takes it off the list
  const [quick, setQuick] = useState(false);
  if (id && !entry) return <Screen><Txt>That entry no longer exists.</Txt></Screen>;
  if (check && !payment) return <Screen><Txt>That payment was already dealt with.</Txt></Screen>;
  return (
    <Screen>
      <Stack.Screen options={{ title: entry ? "Edit entry" : "Add", headerRight: entry || payment ? undefined : () => <Button small variant="ghost" title={quick ? "Use the form" : "Type one line"} onPress={() => setQuick(!quick)} /> }} />
      {quick ? <QuickLine /> : <EntryForm key={id ?? type ?? "new"} entry={entry} payment={payment} first={TYPES.find((t) => t === type)} />}
    </Screen>
  );
}

/** Back to where the person came from. Opened from a widget there is no such page, so Home it is. */
const leave = (router: ReturnType<typeof useRouter>) => (router.canGoBack() ? router.back() : router.replace("/"));

const done = () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

function EntryForm({ entry, payment, first = "expense" }: { entry: Entry | null; payment: ToCheck | null; first?: Type }) {
  const from: EntryInput | null = entry ?? (payment && asEntry(payment)); // what the form starts with
  const router = useRouter();
  const { months, rates, looks } = useWorkspace();
  const titles = useData(listTitles);
  const lastAccount = useData((db) => getSetting(db, "last-account"));
  const goals = useData(listGoals);
  const checked = useData(isCaptureOn);
  const back = !!entry && entry.amount < 0; // money given back
  const [type, setType] = useState<Type>(from ? (from.bucket === SAVINGS_BUCKET ? "saving" : from.kind) : first);
  const kind: EntryKind = type === "saving" ? "expense" : type;
  const loan = type === "lent" || type === "borrowed";
  const [goal, setGoal] = useState(entry?.goal ?? "");
  const [way, setWay] = useState<Way>("default");
  const [repeat, setRepeat] = useState<Frequency | "">(""); // "" is just once
  const [custom, setCustom] = useState(FIRST_DRAFT);
  const thisMonth = currentMonth(new Date());
  const [due, setDue] = useState(thisMonth + 1); // the month of an upcoming cost
  const [otherSaving, setOtherSaving] = useState(type === "saving" && !!from && !goals.some((g) => g.name.toLowerCase() === from.category.toLowerCase()));
  const [amount, setAmount] = useState(from?.amount ? String(Math.abs(from.amount)) : "");
  const [typing, setTyping] = useState(!from?.amount); // the popup with the number pad; a new entry opens it by itself
  const { locked } = useLock();
  const [category, setCategory] = useState(from?.category ?? "");
  const [bucket, setBucket] = useState(from?.bucket && from.bucket !== SAVINGS_BUCKET ? from.bucket : "Fundamentals");
  const [name, setName] = useState(from && from.name !== from.category ? from.name : "");
  const [note, setNote] = useState(entry?.note ?? "");
  const [date, setDate] = useState(from?.date ?? localISO(new Date()));
  const [accountPick, setAccount] = useState<string | null>(entry ? entry.account : from?.account || null);
  const [toPick, setTo] = useState(entry?.to_account ?? "");
  const [keepPick, setKeep] = useState(entry?.bucket === SAVINGS_BUCKET ? entry.to_account : ""); // "" is the same account
  const [time, setTime] = useState(from ? (from.time ?? "") : clockOf(new Date()));
  const [byTitle, setByTitle] = useState(false); // the category came with the title
  const [error, setError] = useState("");

  const accounts = monthForDate(months, date, localISO(new Date()))?.accounts ?? [];
  const has = (a: string) => accounts.some((x) => x.account === a);
  // An entry from before may have none; it stays so until one is picked. A month without accounts has nothing to pick.
  const account = entry || accounts.length ? (accountPick ?? usualAccount(accounts, lastAccount)) : "";
  const to = toPick || (accounts.find((a) => a.account !== account)?.account ?? "");
  // Also when the goal is gone since, so that a change of the note loses nothing.
  const named = goals.some((g) => g.name.toLowerCase() === category.toLowerCase()) || (!!entry?.to_account && category === entry.category);
  const canKeep = type === "saving" && named && accounts.length > 0;
  const keep = canKeep && keepPick !== account ? keepPick : "";

  const categories = useMemo(
    () => type === "saving"
      ? goals.map((g) => ({ name: g.name, bucket: SAVINGS_BUCKET }))
      : type === "expense" || type === "income" ? categoryOptions(type, looks, months).filter((o) => o.bucket !== SAVINGS_BUCKET) : [],
    [type, goals, looks, months],
  );
  const suggestions = useMemo(() => suggestionsFor(type, titles, categories), [type, titles, categories]);
  /** The person chose it, so a title no longer changes it. */
  const pickCategory = (n: string, b = "") => { setCategory(n); setByTitle(false); if (b) setBucket(b); };
  const fileUnder = (p: Suggestion) => {
    setCategory(p.category);
    setByTitle(true);
    setOtherSaving(false);
    if (p.bucket && p.bucket !== SAVINGS_BUCKET) setBucket(p.bucket);
  };
  const typeTitle = (t: string) => {
    setName(t);
    if (loan || (category && !byTitle)) return;
    const known = matchTitle(t, suggestions);
    if (known) fileUnder(known);
    else if (byTitle) pickCategory("");
  };
  const changeType = (t: Type) => { setType(t); setWay("default"); setRepeat(""); pickCategory(""); setGoal(""); setOtherSaving(false); setError(""); };
  const changeWay = (w: Way | "lent" | "borrowed") => {
    if (w === "lent" || w === "borrowed") return changeType(w);
    if (loan) changeType(TAB_OF[type]);
    setWay(w);
    setRepeat(w === "subscription" || w === "repeats" ? "monthly" : "");
    setGoal("");
    setError("");
  };
  const currency = kind === "transfer" ? normaliseCurrency(accounts.find((a) => a.account === account)?.currency) : "NPR";

  const save = () => {
    if (kind === "transfer" && !entry && accounts.length < 2) return setError("Add at least two accounts first, under More, Accounts.");
    const value = parseAmount(amount);
    if (way === "upcoming") {
      const problem = change((db, now) => addPlanned(db, { name, category, bucket, amount: value, month: due }, now));
      if (problem) return setError(problem);
      done();
      return leave(router);
    }
    const input: EntryInput = { kind, category, name, amount: back ? -value : value, date, time, account, to_account: type === "saving" ? keep : to, bucket: type === "saving" ? SAVINGS_BUCKET : bucket, note, goal: type === "transfer" || type === "saving" ? "" : goal };
    const problem = change((db) => {
      if (entry) return updateEntry(db, entry.id, input, rates);
      if (payment) return void addChecked(db, payment, [input], rates);
      if (repeat && !loan && !keep && type !== "transfer") addRepeating(db, input, repeat, rates, repeat === "custom" ? readDraft(custom) : undefined);
      else addEntries(db, [input], rates);
      if (account) setSetting(db, "last-account", account);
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

  const receives = (kind === "income" || kind === "borrowed") !== back;
  const amountLabel = currency === "NPR" ? "Amount" : `Amount (${currency})`; // rupees go without saying
  const accountLabel = type === "transfer" ? "From this account" : type === "saving" ? (back ? "Put it back in" : "From this account") : receives ? "Which account did it go into?" : loan ? "Which account did it come from?" : "Which account did you pay from?";
  return (
    <>
      {entry && loan ? <LoanStatus entry={entry} /> : null}
      {back ? (
        <Txt color="mutedText">{type === "borrowed" ? "Money you paid back" : "Money you got back"}</Txt>
      ) : (
        <>
          <Tabs options={TABS} value={TAB_OF[type]} onChange={(t) => { if (t !== TAB_OF[type]) changeType(t); }} />
          {type === "transfer" || type === "saving" ? null : (
            <Labeled label="What type is it?">
              <Chips
                value={loan ? type : way} onChange={changeWay}
                options={[
                  { value: "default", label: "Default" }, { value: "lent", label: "Lent" }, { value: "borrowed", label: "Borrowed" },
                  ...(entry || payment ? [] : [
                    ...(type === "income" || type === "borrowed" ? [] : [{ value: "upcoming" as const, label: "Upcoming" }, { value: "subscription" as const, label: "Subscription" }]),
                    { value: "repeats" as const, label: "Repeats" },
                  ]),
                ]}
              />
            </Labeled>
          )}
          {type === "expense" || type === "income" ? (way === "default" ? null : <Txt kind="small">{EXPLAIN[way]}</Txt>) : <Txt kind="small">{EXPLAIN[type]}</Txt>}
        </>
      )}
      {payment?.text && !amountsHidden() ? <Txt kind="small" color="mutedText">{payment.text}</Txt> : null}
      <Card>
        <PlainFields>
          <AmountButton label={amountLabel} value={amount} onPress={() => setTyping(true)} />
          {/* Not while locked: opened from a widget it would come up above the lock's cover, with the balances. */}
          <AmountSheet open={typing && !locked} onClose={() => setTyping(false)} label={amountLabel} value={amount} onChangeText={setAmount}>
            {way === "upcoming" || !accounts.length ? null : <AccountStrip label={type === "transfer" || type === "saving" ? accountLabel : "Account"} accounts={accounts} value={account} onChange={setAccount} />}
          </AmountSheet>
          <TitleField
            label={type === "lent" ? "Lent to" : type === "borrowed" ? "Borrowed from" : "Title (optional)"}
            placeholder={loan ? "Name" : category || (type === "expense" ? "Lunch" : undefined)}
            value={name}
            onChange={typeTitle}
            suggestions={suggestions}
            onPick={(p) => { setName(p.title); if (!loan) fileUnder(p); }}
          />
          {loan ? <Txt kind="small" color="mutedText">{type === "lent" ? "It stays under Lent and borrowed until you get it back." : "It stays under Lent and borrowed until you pay it back."}</Txt> : null}
          {type === "expense" || type === "income" ? <CategoryPicker key={type} kind={type} spendingOnly value={category} onPick={pickCategory} /> : null}
          {way === "upcoming" ? (
            <Labeled label="In which month will you pay it?">
              <Chips options={Array.from({ length: 13 }, (_, i) => ({ value: thisMonth + i, label: monthLabel(thisMonth + i) }))} value={due} onChange={setDue} />
            </Labeled>
          ) : (
            <>
              {type === "transfer" ? (
                <>
                  <AccountStrip label={accountLabel} accounts={accounts} value={account} onChange={setAccount} />
                  <AccountStrip label="To this account" accounts={accounts} value={to} onChange={setTo} />
                </>
              ) : accounts.length ? (
                <AccountStrip label={accountLabel} accounts={accounts} value={account} onChange={setAccount} />
              ) : (
                <Txt kind="small" color="mutedText">This month has no accounts, so no balance changes. You can add one under More, Accounts.</Txt>
              )}
              {type === "transfer" || type === "saving" ? (
                <Labeled label={type === "transfer" ? "Or put it into a goal" : "Which goal?"}>
                  <Chips
                    value={type === "transfer" ? "" : otherSaving ? OTHER_SAVING : (goals.find((g) => g.name.toLowerCase() === category.toLowerCase())?.name ?? null)}
                    options={[...(back ? [] : [{ value: "", label: "No goal" }]), ...goals.map((g) => ({ value: g.name, label: g.name, detail: g.target_amount > 0 ? `${formatNPR(g.collected_total)} of ${formatNPR(g.target_amount)}` : formatNPR(g.collected_total) })), { value: OTHER_SAVING, label: "Other savings" }]}
                    onChange={(g) => {
                      if (!g) return changeType("transfer");
                      if (type === "transfer") { setAccount(account); changeType("saving"); } // the account on screen stays
                      setOtherSaving(g === OTHER_SAVING);
                      pickCategory(g === OTHER_SAVING ? "" : g);
                    }}
                  />
                </Labeled>
              ) : null}
              {type === "saving" && !goals.length && !otherSaving ? <Button small variant="secondary" title="Make a goal first" onPress={() => router.replace("/goals")} /> : null}
              {type === "saving" && otherSaving ? <CategoryPicker kind="expense" savingsOnly value={category} onPick={pickCategory} /> : null}
              {canKeep ? (
                <Labeled label={back ? "It was kept in" : "Keep it in"}>
                  <Chips
                    value={keep} onChange={setKeep}
                    options={[{ value: "", label: account ? `Same account (${account})` : "Not written down" }, ...accounts.filter((a) => a.account !== account).map((a) => ({ value: a.account, label: a.account, detail: accountDetail(a) })), ...(keep && !has(keep) ? [{ value: keep, label: keep }] : [])]}
                  />
                </Labeled>
              ) : null}
              {(goals.length || goal) && type !== "saving" && type !== "transfer" && way === "default" ? (
                <Labeled label={type === "income" || type === "borrowed" ? "Put it into a goal? (optional)" : "Pay with money from a goal? (optional)"}>
                  <Chips
                    value={goal} onChange={setGoal}
                    options={[{ value: "", label: "No goal" }, ...goals.filter((g) => g.collected_total > 0 || g.name === goal || type === "income" || type === "borrowed").map((g) => ({ value: g.name, label: g.name, detail: formatNPR(g.collected_total) }))]}
                  />
                </Labeled>
              ) : null}
              <DateField label={repeat ? "First time" : "Date"} value={date} onChange={setDate} />
              <TimeField label="Time" value={time} onChange={setTime} />
            </>
          )}
          {type === "expense" ? <BucketPicker noSavings value={bucket} onChange={setBucket} /> : null}
          {!entry && !payment && !keep && (type === "saving" || way === "subscription" || way === "repeats") ? (
            <>
              <Labeled label={type === "saving" ? "Does it repeat?" : "How often?"}>
                <Chips options={type === "saving" ? [{ value: "", label: "Just once" }, ...OFTEN] : way === "subscription" ? OFTEN.filter((o) => o.value !== "weekly") : OFTEN} value={repeat} onChange={(v) => setRepeat(v as Frequency | "")} />
              </Labeled>
              {repeat === "custom" ? <CustomRepeat value={custom} onChange={setCustom} /> : null}
              {repeat ? <Txt kind="small" color="mutedText">{checked ? "It waits under Payments to check" : "A new entry is added by itself"} each time it is due{repeat === "weekly" || (repeat === "custom" && (custom.unit === "day" || custom.unit === "week")) ? "" : ", on the same day of the month"}. Stop it under Bills and limits.</Txt> : null}
            </>
          ) : null}
          {way === "upcoming" ? null : <Field label="Note (optional)" value={note} onChangeText={setNote} />}
        </PlainFields>
      </Card>
      {entry && !entry.linked ? <Txt kind="small" color="mutedText">This one is only on the list. It is not counted in the month, so changing it changes no totals.</Txt> : null}
      <Problem text={error} />
      <Button title={entry ? "Save changes" : way === "upcoming" ? "Add upcoming cost" : way === "subscription" ? "Add subscription" : SAVE[type]} onPress={save} />
      {entry ? <Button title="Delete" variant="danger" onPress={remove} /> : null}
    </>
  );
}

/** Whether a loan is settled, and the button that settles it, so nobody has to delete it. */
function LoanStatus({ entry }: { entry: Entry }) {
  const [settling, setSettling] = useState(false);
  const loan = useData((db) => listLoans(db).find((l) => l.kind === entry.kind && l.person.toLowerCase() === entry.name.toLowerCase()), [entry.kind, entry.name]) ?? null;
  if (entry.amount < 0 || (entry.kind !== "lent" && entry.kind !== "borrowed")) return null;
  const lent = entry.kind === "lent";
  if (!entry.linked || !loan || entry.still_open < 0.005) {
    return <Card title="Settled"><Txt color="mutedText">{lent ? `${entry.name} gave it all back.` : `You paid ${entry.name} back.`}</Txt></Card>;
  }
  return (
    <Card title={lent ? `${entry.name} still owes you ${formatNPR(entry.still_open)}` : `You still owe ${entry.name} ${formatNPR(entry.still_open)}`} note={entry.still_open < entry.amount ? `Of ${formatNPR(entry.amount)}` : undefined}>
      <Button variant="secondary" title={SETTLE[entry.kind]} onPress={() => setSettling(true)} />
      <SettleSheet loan={settling ? loan : null} account={entry.account} onClose={() => setSettling(false)} />
    </Card>
  );
}

const EXAMPLES = [
  ["coffee 150 esewa", "Spending, paid from the account eSewa"],
  ["groceries 2000 laxmi sunrise", "A bank's full name also finds an account called LSL"],
  ["+salary 30000", "Income: start with +"],
  ["coffee 150 #fun", "#fund is a need, #fun is a want, #future is savings"],
  ["gift 500 #dashain", "Any other # is a tag, to add up one event"],
  ["mart 3000 = food 2000 + household", "One receipt, split into two categories"],
];

/** For fast typers: "coffee 150 #fun esewa". Works for today. It shows what was understood, and each part can be changed. */
function QuickLine() {
  const router = useRouter();
  const { months, looks, rates } = useWorkspace();
  const lastAccount = useData((db) => getSetting(db, "last-account"));
  const kept = useData((db) => JSON.parse(getSetting(db, "quick-lines") || "[]") as string[]);
  const titles = useData(listTitles);
  const [line, setLine] = useState("");
  const [pick, setPick] = useState<QuickPick>({});
  const [error, setError] = useState("");
  const today = localISO(new Date());
  const read = (text: string, picked: QuickPick) => planQuickLine({ line: text, date: today, today, months, looks, titles, pick: picked, lastAccount });
  const now = read(line, pick);
  const plan = now.ok ? now.plan : null;
  const type = (text: string) => {
    setLine(text);
    setError("");
    if (!text.trim()) setPick({}); // another entry starts
  };

  const add = (text: string, picked: QuickPick, keep: boolean) => {
    const result = read(text, picked);
    if (!result.ok) return setError(result.message);
    const { entries, tag, unsure, accountGuessed } = result.plan;
    if (unsure) {
      setLine(text); // a kept line that needs an answer first
      return setError("Which category is it? Pick one above, or make a new one there.");
    }
    if (accountGuessed && text !== line) {
      setLine(text);
      return setError("Is the account right? Change it above if not, then tap Add.");
    }
    const problem = change((db) => {
      addEntries(db, entries.map((e) => ({ ...e, time: clockOf(new Date()) })), rates);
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
      <Field autoFocus label="What was it, and how much?" placeholder="coffee 150 esewa" autoCapitalize="none" value={line} onChangeText={type} onSubmitEditing={() => add(line, pick, false)} />
      {plan ? <Understood plan={plan} accounts={pickCurrentMonth(months)?.accounts ?? []} onPick={(p) => { setPick({ ...pick, ...p }); setError(""); }} /> : (
        <>
          <Txt kind="small" color="mutedText">
            Type what it was and how much, then the account if you like. It is added with today&apos;s date.
          </Txt>
          {EXAMPLES.map(([text, means]) => (
            <View key={text}>
              <Txt bold>{text}</Txt>
              <Txt kind="small" color="mutedText">{means}</Txt>
            </View>
          ))}
        </>
      )}
      <Problem text={error} />
      <Button title="Add" disabled={!line.trim()} onPress={() => add(line, pick, false)} />
      <Button title="Add, and keep as a button here" variant="secondary" disabled={!line.trim()} onPress={() => add(line, pick, true)} />
      {kept.map((t) => (
        <View key={t} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ flex: 1 }}><Button small variant="secondary" title={t} onPress={() => { setPick({}); add(t, {}, false); }} /></View>
          <Button small variant="ghost" title="Remove" onPress={() => forget(t)} />
        </View>
      ))}
    </Card>
  );
}

/** What a typed line will save. The category and account are the same rows as in the form. */
function Understood({ plan, accounts, onPick }: { plan: QuickLinePlan; accounts: AccountBalance[]; onPick: (p: QuickPick) => void }) {
  const [first] = plan.entries;
  const split = plan.entries.length > 1;
  const saving = first.bucket === SAVINGS_BUCKET;
  const kind = first.kind === "income" ? "income" : "expense";
  const total = plan.entries.reduce((s, e) => s + e.amount, 0);
  return (
    <>
      <View>
        <Txt kind="small" color="mutedText">{saving ? "Moved to savings" : kind === "income" ? "Income" : "Spending"}{plan.tag ? `, with the tag #${plan.tag.tag}` : ""}</Txt>
        <Txt kind="title">{first.name || first.category}: {formatNPR(total)}</Txt>
        {split ? plan.entries.map((e, i) => <Txt key={i} kind="small" color="mutedText">{e.category}: {formatNPR(e.amount)}</Txt>) : null}
      </View>
      {split || saving ? null : <CategoryPicker key={kind} kind={kind} spendingOnly value={plan.unsure ? "" : first.category} onPick={(category, bucket) => onPick({ category, bucket })} />}
      {accounts.length ? <AccountStrip label={kind === "income" ? "Paid into" : "Paid from"} accounts={accounts} value={first.account} onChange={(account) => onPick({ account })} /> : null}
    </>
  );
}
