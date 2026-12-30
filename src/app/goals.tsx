/** Savings goals: how far, how fast, and moving money in or out. */
import { useRouter } from "expo-router";
import { Plus } from "@/components/icons";
import { useState } from "react";
import { View } from "react-native";
import { DateField } from "@/components/DateField";
import { AmountField } from "@/components/AmountField";
import { Bar, Between, Button, Card, Chips, confirm, Fact, Field, Labeled, Problem, Row, Screen, Sheet, Txt } from "@/components/ui";
import { pickCurrentMonth, type Goal } from "@/core/types";
import { goalEntries } from "@/data/entries";
import { deleteGoal, listGoals, moveGoalMoney, saveGoal } from "@/data/goals";
import { AccountStrip } from "@/features/AccountStrip";
import { EntryRow } from "@/features/EntryRow";
import { bucketTargets } from "@/lib/buckets";
import { formatMoney, heldIn, totalInNPR } from "@/lib/currency";
import { formatNPR, formatShortDate, parseAmount } from "@/lib/format";
import { monthFigures, SAVINGS_BUCKET } from "@/lib/money";
import { goalMoneyFrom, goalOutlook } from "@/lib/whatif";
import { change, useData, useWorkspace } from "@/store";

export default function Goals() {
  const router = useRouter();
  const goals = useData(listGoals);
  const { months, rates } = useWorkspace();
  const [edit, setEdit] = useState<Goal | "new" | null>(null);
  const [history, setHistory] = useState("");
  const [move, setMove] = useState<Goal | null>(null);
  const month = pickCurrentMonth(months);
  const label = month?.name ?? "";
  const thisMonth = month ? monthFigures(month).saved : 0;
  const savingsAccounts = (month?.accounts ?? []).filter((a) => a.savings);
  const aim = month ? (bucketTargets(month).find((t) => t.bucket === SAVINGS_BUCKET)?.target ?? 0) : 0;
  const saved = goals.reduce((s, g) => s + g.collected_total, 0) + totalInNPR(savingsAccounts, rates).total;
  return (
    <Screen>
      <Between>
        <View>
          <Txt kind="small" color="mutedText">Saved so far</Txt>
          <Txt kind="title" amount>{formatNPR(saved)}</Txt>
        </View>
        <Button small icon={Plus} title="New goal" onPress={() => setEdit("new")} />
      </Between>
      {aim > 0 || thisMonth ? (
        <Card title="Saved this month">
          <Between>
            <Txt amount>{thisMonth < 0 ? `${formatNPR(-thisMonth)} taken out` : formatNPR(thisMonth)}</Txt>
            {aim > 0 && thisMonth >= 0 ? <Txt color="mutedText">of {formatNPR(aim)}</Txt> : null}
          </Between>
          <Bar value={Math.max(0, thisMonth)} max={aim || thisMonth} />
        </Card>
      ) : null}
      <Card title="Savings accounts" note={savingsAccounts.length ? undefined : "None yet. Pick an account you save in, and its money stops counting as money to spend."}>
        {savingsAccounts.map((a) => <Fact key={a.account} label={a.account} hint={a.in_goals ? `${formatMoney(a.in_goals, a.currency)} of it is for goals` : undefined} value={formatMoney(heldIn(a), a.currency)} />)}
        <Button small variant="secondary" title="Choose which accounts are savings" onPress={() => router.push("/accounts")} />
      </Card>
      {!goals.length ? <Card><Txt color="mutedText">No goals yet. A goal is something you save for, such as a laptop or a trip. Tap New goal to make one, then add money to it.</Txt></Card> : null}
      {goals.map((g) => {
        const o = goalOutlook(g, label);
        return (
          <Card key={g.name} title={g.name} note={g.remarks || undefined}>
            <Between>
              <Txt amount>{formatNPR(g.collected_total)}</Txt>
              {g.target_amount > 0 ? <Txt color="mutedText">of {formatNPR(g.target_amount)}</Txt> : null}
            </Between>
            {g.target_amount > 0 ? <Bar value={g.collected_total} max={g.target_amount} height={10} /> : null}
            <Txt kind="small" color="mutedText">
              {g.target_amount <= 0
                ? "You have not said how much you need. Tap Edit to add it."
                : o.remaining <= 0
                ? "Done. You have it all."
                : g.monthly_pace > 0
                  ? `At ${formatNPR(g.monthly_pace)} a month you get there in ${o.finishLabel}.`
                  : "Nothing was added in the last months, so there is no finish date yet."}
            </Txt>
            {g.target_amount > 0 && g.target_date && o.neededPerMonth !== null ? (
              <Txt kind="small" color={o.onTrack ? "primary" : "warning"}>
                {o.onTrack ? "On track" : `Needs ${formatNPR(o.neededPerMonth)} a month`} for {formatShortDate(g.target_date)}.
              </Txt>
            ) : null}
            {g.places.length ? (
              <Txt kind="small" color="mutedText">Kept in {g.places.map((p) => (g.places.length > 1 ? `${p.account} (${formatNPR(p.amount)})` : p.account)).join(", ")}</Txt>
            ) : null}
            <Sources list={g.sources} />
            <Row style={{ flexWrap: "wrap", gap: 4 }}>
              <Button small variant="secondary" title="Add or take out" name={`Add or take out: ${g.name}`} onPress={() => setMove(g)} />
              <Button small variant="ghost" title="History" name={`History of ${g.name}`} onPress={() => setHistory(g.name)} />
              <Button small variant="ghost" title="Edit" name={`Edit ${g.name}`} onPress={() => setEdit(g)} />
            </Row>
          </Card>
        );
      })}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit === "new" ? "New goal" : "Edit goal"}>
        {edit ? <GoalForm goal={edit === "new" ? null : edit} onDone={() => setEdit(null)} /> : null}
      </Sheet>
      <Sheet open={!!history} onClose={() => setHistory("")} title={history}>
        {history ? <GoalHistory goal={history} onOpen={() => setHistory("")} /> : null}
      </Sheet>
      <Sheet open={!!move} onClose={() => setMove(null)} title={move ? `${move.name}: add or take out` : ""}>
        {move ? <MoveForm goal={move} onDone={() => setMove(null)} /> : null}
      </Sheet>
    </Screen>
  );
}

/** "Came from Bank (NPR 500)", and how much has no account written down. */
function Sources({ list }: { list: Goal["sources"] }) {
  const known = list.filter((p) => p.account);
  const unknown = list.find((p) => !p.account);
  if (!list.length) return null;
  return (
    <Txt kind="small" color="mutedText">
      {known.length ? `Came from ${known.map((p) => `${p.account} (${formatNPR(p.amount)})`).join(", ")}. ` : ""}
      {unknown ? `${formatNPR(unknown.amount)} was added without naming an account.` : ""}
    </Txt>
  );
}

const SHOWN = 40;
/** Where a goal's money came from and what it paid for. */
function GoalHistory({ goal, onOpen }: { goal: string; onOpen: () => void }) {
  const list = useData((db) => goalEntries(db, goal, SHOWN), [goal]);
  if (!list.length) return <Txt color="mutedText">Nothing yet. Tap Add or take out on the goal, or + and To a goal.</Txt>;
  return (
    <>
      {list.map((e) => <EntryRow key={e.id} entry={e} showDate goalView onOpen={onOpen} />)}
      {list.length === SHOWN ? <Txt kind="small" color="mutedText">The latest {SHOWN}. Search for the goal under Transactions to see all.</Txt> : null}
    </>
  );
}

function GoalForm({ goal, onDone }: { goal: Goal | null; onDone: () => void }) {
  const [name, setName] = useState(goal?.name ?? "");
  const [target, setTarget] = useState(goal ? String(goal.target_amount) : "");
  const [have, setHave] = useState(goal ? String(goal.collected_total) : "");
  const [date, setDate] = useState(goal?.target_date ?? "");
  const [remarks, setRemarks] = useState(goal?.remarks ?? "");
  const [error, setError] = useState("");
  const save = () => {
    const problem = change((db, now) =>
      saveGoal(db, { name, target_amount: target.trim() ? parseAmount(target) : 0, collected_total: have.trim() ? parseAmount(have) : 0, target_date: date, remarks, type: goal?.type ?? "Need" }, now),
    );
    if (problem) setError(problem);
    else onDone();
  };
  return (
    <>
      <Field label="What are you saving for?" placeholder="Laptop" value={name} onChangeText={setName} editable={!goal} />
      <AmountField label="How much you need (NPR, optional)" value={target} onChangeText={setTarget} />
      <AmountField label="Saved so far (NPR)" value={have} onChangeText={setHave} />
      <DateField label="By when (optional)" value={date} onChange={setDate} optional />
      <Field label="Note (optional)" value={remarks} onChangeText={setRemarks} />
      <Problem text={error} />
      <Button title="Save" onPress={save} />
      {goal ? (
        <Button
          title="Delete goal"
          variant="danger"
          onPress={() => confirm(`Delete "${goal.name}"?`, "Its history goes too. Your months stay as they are.", "Delete", () => { change((db) => deleteGoal(db, goal.name)); onDone(); })}
        />
      ) : null}
    </>
  );
}

/** "holds NPR 500" when part of the goal is there already. */
function keptDetail(goal: Goal, account: string, from: string) {
  const held = goal.places.find((p) => p.account.toLowerCase() === account.toLowerCase());
  return [account === from && "same account", held && `holds ${formatNPR(held.amount)}`].filter(Boolean).join(" · ") || undefined;
}

function MoveForm({ goal, onDone }: { goal: Goal; onDone: () => void }) {
  const { months, rates } = useWorkspace();
  const accounts = pickCurrentMonth(months)?.accounts ?? [];
  const [toGoal, setToGoal] = useState(1);
  const [account, setAccount] = useState([...accounts].sort((a, b) => b.amount - a.amount)[0]?.account ?? "");
  const [keepPick, setKeep] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const keep = keepPick ?? (toGoal ? account : goalMoneyFrom(goal, account, accounts));
  const save = () => {
    const problem = change((db, now) => moveGoalMoney(db, { goal: goal.name, account, amount: parseAmount(amount), toGoal: toGoal === 1, keepIn: keep }, rates, now));
    if (problem) setError(problem);
    else onDone();
  };
  return (
    <>
      <Chips options={[{ value: 1, label: "Add money" }, { value: 0, label: "Take money out" }]} value={toGoal} onChange={(v) => { setToGoal(v); setKeep(null); }} />
      <AccountStrip label={toGoal ? "Take it from" : "Put it in"} accounts={accounts} value={account} onChange={setAccount} />
      <Labeled label={toGoal ? "Keep it in" : "It is kept in"}>
        <Chips value={keep} onChange={setKeep} options={accounts.map((a) => ({ value: a.account, label: a.account, detail: keptDetail(goal, a.account, account) }))} />
      </Labeled>
      <AmountField label="Amount (NPR)" value={amount} onChangeText={setAmount} />
      <Problem text={error} />
      <Button title={toGoal ? "Add to the goal" : "Take out of the goal"} onPress={save} />
    </>
  );
}
