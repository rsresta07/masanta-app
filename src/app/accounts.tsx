/** Every account: which ones are money to spend, and adding, correcting or removing one. */
import { Pencil, Plus } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { AmountField } from "@/components/AmountField";
import { Button, Card, confirm, Fact, Field, IconButton, Line, Problem, Row, Screen, Select, Sheet, Toggle, Txt } from "@/components/ui";
import { pickCurrentMonth, type AccountBalance } from "@/core/types";
import { addAccount, removeAccount, setAccountHidden, setAccountSavings, updateAccount } from "@/data/accounts";
import { followsCashew } from "@/data/cashewSync";
import { BASE_CURRENCY, currencyOptions, formatMoney, heldIn, toNPR, totalInNPR } from "@/lib/currency";
import { formatNPR, parseAmount } from "@/lib/format";
import { startedWith } from "@/lib/money";
import { change, useData, useWorkspace } from "@/store";

export default function Accounts() {
  const { months, rates } = useWorkspace();
  const month = pickCurrentMonth(months);
  const cashew = useData((db) => !!month && followsCashew(db, month.id), [month?.id]);
  const [form, setForm] = useState<AccountBalance | "new" | null>(null);
  const [error, setError] = useState("");
  if (!month) return null;
  const spend = month.accounts.filter((a) => !a.savings);

  return (
    <Screen>
      <Card title="Money to spend">
        <Txt kind="hero" amount>{formatNPR(totalInNPR(spend, rates).total)}</Txt>
        <Fact label="You started this month with" value={formatNPR(startedWith(month))} />
      </Card>
      <Card
        title="Your accounts"
        note="On: money to spend. Off: savings, left out of what you started with and what is left."
        right={cashew ? undefined : <IconButton icon={Plus} label="Add an account" color="primary" onPress={() => setForm("new")} />}
      >
        {month.accounts.length ? null : <Txt color="mutedText">No accounts yet. Tap + to add one.</Txt>}
        {month.accounts.map((a, i) => (
          <View key={a.account} style={{ gap: 12 }}>
            {i ? <Line /> : null}
            <Row>
              <View style={{ flex: 1 }}>
                <Toggle label={a.account} value={!a.savings} onChange={(on) => setError(change((db) => void setAccountSavings(db, a.account, !on)))} />
                <Txt kind="small" color="mutedText"><Txt kind="small" amount color="mutedText">{formatMoney(heldIn(a), a.currency)}</Txt> · {a.savings ? "savings" : "money to spend"}{a.in_goals ? `, ${formatMoney(a.in_goals, a.currency)} of it for goals` : ""}</Txt>
              </View>
              {cashew ? null : <IconButton icon={Pencil} label={`Edit ${a.account}`} onPress={() => setForm(a)} />}
            </Row>
          </View>
        ))}
        <Problem text={error} />
        {cashew ? (
          <Txt kind="small" color="mutedText">Cashew keeps these accounts up to date. Add, rename or correct one in Cashew and export again.</Txt>
        ) : (
          <Button title="Add an account" icon={Plus} variant="secondary" onPress={() => setForm("new")} />
        )}
      </Card>
      {month.accounts.length ? (
        <Card title="Show on Home" note="Turned off, an account still counts and you can still pick it when you add something.">
          {month.accounts.map((a) => (
            <Toggle key={a.account} label={a.account} value={!a.hidden} onChange={(on) => setError(change((db) => void setAccountHidden(db, a.account, !on)))} />
          ))}
        </Card>
      ) : null}
      <Txt kind="small" color="mutedText">Paying from savings still shows as spending. To move money between accounts, tap + and choose Transfer.</Txt>
      <Sheet open={form !== null} onClose={() => setForm(null)} title={form === "new" ? "Add an account" : "Edit account"}>
        {form ? <AccountForm key={form === "new" ? "" : form.account} account={form === "new" ? null : form} started={startedWith(month)} onDone={() => setForm(null)} /> : null}
      </Sheet>
    </Screen>
  );
}

function AccountForm({ account: old, started, onDone }: { account: AccountBalance | null; started: number; onDone: () => void }) {
  const { rates } = useWorkspace();
  const [name, setName] = useState(old?.account ?? "");
  const [amount, setAmount] = useState(old ? String(heldIn(old)) : "");
  const [currency, setCurrency] = useState(old?.currency ?? BASE_CURRENCY);
  const [savings, setSavings] = useState(!!old?.savings);
  const [inStart, setInStart] = useState(true);
  const [error, setError] = useState("");
  const goals = old?.in_goals ?? 0;
  const typed = (amount.trim() === "" ? 0 : parseAmount(amount)) - goals;
  const diff = toNPR(typed - (old?.amount ?? 0), currency, rates) ?? 0;

  const finish = (problem: string) => (problem ? setError(problem) : onDone());
  const save = () => {
    if (goals && typed < 0) return setError(`${formatMoney(goals, currency)} in it belongs to goals. Change that under Goals first.`);
    const input = { account: name, amount: typed, currency, savings, inStart };
    finish(change((db, now) => (old ? updateAccount(db, old.account, input, now) : addAccount(db, input, now))));
  };
  const remove = () =>
    confirm(`Remove ${old!.account}?`, `Its ${formatMoney(old!.amount, old!.currency)}${goals ? ", without what is kept for goals," : ""} is no longer counted from this month on. Your entries and earlier months stay.`, "Remove", () =>
      finish(change((db, now) => removeAccount(db, old!.account, now))),
    );

  return (
    <>
      <Field label="Name" placeholder="Bank" value={name} onChangeText={setName} />
      <AmountField label="In it now" signed value={amount} onChangeText={setAmount} />
      {old ? null : <Select label="Currency" value={currency} options={currencyOptions(rates).map((r) => ({ value: r, label: r }))} onChange={setCurrency} />}
      <Toggle label="Money to spend" value={!savings} onChange={(on) => setSavings(!on)} />
      {!savings && diff ? (
        <>
          <Toggle label="Add the difference to what you started with" value={inStart} onChange={setInStart} />
          <Txt kind="small" color="mutedText">{inStart ? `You started with ${formatNPR(started + diff)} instead of ${formatNPR(started)}.` : "Turn this on if the money was not counted before."}</Txt>
        </>
      ) : null}
      {goals ? <Txt kind="small" color="mutedText">{formatMoney(goals, currency)} of it is kept for goals and is never money to spend.</Txt> : null}
      <Problem text={error} />
      <Button title={old ? "Save" : "Add account"} onPress={save} />
      {old ? <Button title="Remove account" variant="ghost" onPress={remove} /> : null}
    </>
  );
}
