/** Every account in two groups, money to spend and savings, and adding, correcting or removing one. */
import { Pencil, Plus, QrCode } from "@/components/icons";
import { useState } from "react";
import { View } from "react-native";
import { AmountField } from "@/components/AmountField";
import { Between, Button, Card, Chips, confirm, Fact, Field, Labeled, Line, Problem, Row, Screen, Select, Sheet, Toggle, Txt } from "@/components/ui";
import { pickCurrentMonth, type AccountBalance } from "@/core/types";
import { addAccount, removeAccount, setAccountHidden, setAccountSavings, updateAccount } from "@/data/accounts";
import { followsCashew } from "@/data/cashewSync";
import { listQrs } from "@/data/qrs";
import { QrSheet } from "@/features/QrSheet";
import { BASE_CURRENCY, currencyOptions, formatMoney, heldIn, toNPR, totalInNPR } from "@/lib/currency";
import { formatNPR, parseAmount } from "@/lib/format";
import { startedWith } from "@/lib/money";
import { change, useData, useWorkspace } from "@/store";

export default function Accounts() {
  const { months, rates } = useWorkspace();
  const month = pickCurrentMonth(months);
  const cashew = useData((db) => !!month && followsCashew(db, month.id), [month?.id]);
  const [form, setForm] = useState<AccountBalance | "new" | null>(null);
  const qrs = useData(listQrs);
  const [qr, setQr] = useState("");
  if (!month) return null;
  const hasQr = (name: string) => qrs.some((q) => q.account.toLowerCase() === name.toLowerCase());
  const spend = month.accounts.filter((a) => !a.savings);
  const savings = month.accounts.filter((a) => a.savings);
  const rows = (list: AccountBalance[]) =>
    list.map((a) => (
      <View key={a.account} style={{ gap: 8 }}>
        <Line />
        <Between>
          <Txt bold lines={1} style={{ flex: 1 }}>{a.account}</Txt>
          <Txt amount>{formatMoney(heldIn(a), a.currency)}</Txt>
        </Between>
        {a.in_goals ? <Txt kind="small" color="mutedText">{formatMoney(a.in_goals, a.currency)} of it is for goals</Txt> : null}
        {a.hidden ? <Txt kind="small" color="mutedText">Not shown on Home</Txt> : null}
        <Row style={{ gap: 8 }}>
          <Button small variant="secondary" icon={QrCode} title={hasQr(a.account) ? "Show QR" : "Add QR"} name={`${hasQr(a.account) ? "Show" : "Add"} the QR of ${a.account}`} onPress={() => setQr(a.account)} />
          <Button small variant="ghost" icon={Pencil} title="Edit" name={`Edit ${a.account}`} onPress={() => setForm(a)} />
        </Row>
      </View>
    ));

  return (
    <Screen>
      <Card title="Money to spend" note="Accounts you pay from. They count in what you have left.">
        <Txt kind="hero" amount>{formatNPR(totalInNPR(spend, rates).total)}</Txt>
        <Fact label="You started this month with" value={formatNPR(startedWith(month))} />
        {spend.length ? rows(spend) : <Txt color="mutedText">{month.accounts.length ? "No account here. Tap Edit on one below to move it here." : "No accounts yet. Add your bank, your wallet or your cash."}</Txt>}
      </Card>
      {savings.length ? (
        <Card title="Savings" note="Accounts you save in. They are left out of what you can spend.">{rows(savings)}</Card>
      ) : null}
      {cashew ? (
        <Txt kind="small" color="mutedText">Cashew keeps these accounts up to date. To add, rename or correct one, do it in Cashew and export again.</Txt>
      ) : (
        <Button title="Add an account" icon={Plus} onPress={() => setForm("new")} />
      )}
      <Txt kind="small" color="mutedText">Tap Edit to move an account between the two groups. To move money from one account to another, tap + and choose Transfer.</Txt>
      <QrSheet account={qr} onClose={() => setQr("")} />
      <Sheet open={form !== null} onClose={() => setForm(null)} title={form === "new" ? "Add an account" : form ? `Edit ${form.account}` : ""}>
        {form ? <AccountForm key={form === "new" ? "" : form.account} account={form === "new" ? null : form} cashew={cashew} started={startedWith(month)} onDone={() => setForm(null)} /> : null}
      </Sheet>
    </Screen>
  );
}

/** `cashew`: the name and the balance come from there, so only the choices of this app can be changed. */
function AccountForm({ account: old, cashew, started, onDone }: { account: AccountBalance | null; cashew: boolean; started: number; onDone: () => void }) {
  const { rates } = useWorkspace();
  const [name, setName] = useState(old?.account ?? "");
  const [amount, setAmount] = useState(old ? String(heldIn(old)) : "");
  const [currency, setCurrency] = useState(old?.currency ?? BASE_CURRENCY);
  const [savings, setSavings] = useState(!!old?.savings);
  const [onHome, setOnHome] = useState(!old?.hidden);
  const [inStart, setInStart] = useState(true);
  const [error, setError] = useState("");
  const goals = old?.in_goals ?? 0;
  const typed = (amount.trim() === "" ? 0 : parseAmount(amount)) - goals;
  const diff = toNPR(typed - (old?.amount ?? 0), currency, rates) ?? 0;

  const finish = (problem: string) => (problem ? setError(problem) : onDone());
  const save = () => {
    if (!cashew && goals && typed < 0) return setError(`${formatMoney(goals, currency)} in it belongs to goals. Change that under Goals first.`);
    const input = { account: name, amount: typed, currency, savings, inStart };
    finish(
      change((db, now) => {
        if (!old) return addAccount(db, input, now);
        setAccountHidden(db, old.account, !onHome); // first: a new name takes it along
        if (cashew) setAccountSavings(db, old.account, savings);
        else updateAccount(db, old.account, input, now);
      }),
    );
  };
  const remove = () =>
    confirm(`Remove ${old!.account}?`, `Its ${formatMoney(old!.amount, old!.currency)}${goals ? ", without what is kept for goals," : ""} is no longer counted from this month on. Your entries and earlier months stay.`, "Remove", () =>
      finish(change((db, now) => removeAccount(db, old!.account, now))),
    );

  return (
    <>
      {cashew ? null : (
        <>
          <Field label="Name" placeholder="Your bank, eSewa, Cash" value={name} onChangeText={setName} />
          <AmountField label={`How much is in it now? (${currency})`} signed value={amount} onChangeText={setAmount} />
          {goals ? <Txt kind="small" color="mutedText">{formatMoney(goals, currency)} of it is kept for goals and is never money to spend.</Txt> : null}
        </>
      )}
      {old ? null : <Select label="Currency" value={currency} options={currencyOptions(rates).map((r) => ({ value: r, label: r }))} onChange={setCurrency} />}
      <Labeled label="What do you use it for?">
        <Chips options={[{ value: 0, label: "Spending" }, { value: 1, label: "Saving" }]} value={savings ? 1 : 0} onChange={(v) => setSavings(v === 1)} />
        <Txt kind="small" color="mutedText">{savings ? "Its money is left out of what you can spend. Paying from it still shows as spending." : "Its money counts in what you have left to spend."}</Txt>
      </Labeled>
      {!cashew && !savings && diff ? (
        <>
          <Toggle label="I already had this money when the month started" value={inStart} onChange={setInStart} />
          <Txt kind="small" color="mutedText">{inStart ? `You started this month with ${formatNPR(started + diff)}, not ${formatNPR(started)}.` : "What you started the month with stays the same."}</Txt>
        </>
      ) : null}
      {old ? (
        <>
          <Toggle label="Show it on Home" value={onHome} onChange={setOnHome} />
          {onHome ? null : <Txt kind="small" color="mutedText">It still counts, and you can still choose it when you add something.</Txt>}
        </>
      ) : null}
      <Problem text={error} />
      <Button title={old ? "Save" : "Add account"} onPress={save} />
      {old && !cashew ? <Button title="Remove account" variant="ghost" onPress={remove} /> : null}
    </>
  );
}
