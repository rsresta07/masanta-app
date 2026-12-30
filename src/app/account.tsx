/** Adding an account, or with `?name=LSL` correcting or removing it. */
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { AmountField } from "@/components/AmountField";
import { Button, Card, Chips, confirm, Field, Labeled, Problem, Screen, Select, Toggle, Txt } from "@/components/ui";
import { pickCurrentMonth, type AccountBalance } from "@/core/types";
import { addAccount, removeAccount, setAccountHidden, setAccountSavings, updateAccount } from "@/data/accounts";
import { followsCashew } from "@/data/cashewSync";
import { BASE_CURRENCY, currencyOptions, formatMoney, heldIn, toNPR } from "@/lib/currency";
import { formatNPR, parseAmount } from "@/lib/format";
import { startedWith } from "@/lib/money";
import { change, useData, useWorkspace } from "@/store";

export default function Account() {
  const router = useRouter();
  const { name } = useLocalSearchParams<{ name?: string }>();
  const month = pickCurrentMonth(useWorkspace().months);
  const cashew = useData((db) => !!month && followsCashew(db, month.id), [month?.id]);
  const [account] = useState(() => month?.accounts.find((a) => a.account === name) ?? null); // as it was: saving may rename or remove it
  if (!month) return null;
  return (
    <Screen>
      <Stack.Screen options={{ title: account ? `Edit ${account.account}` : "Add an account" }} />
      <Card>
        <AccountForm account={account} cashew={cashew} started={startedWith(month)} onDone={() => router.back()} />
      </Card>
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
        if (!old) return addAccount(db, { ...input, hidden: !onHome }, now);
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
      <Toggle label="Show it on Home" value={onHome} onChange={setOnHome} />
      {onHome ? null : <Txt kind="small" color="mutedText">It still counts, and you can still choose it when you add something.</Txt>}
      <Problem text={error} />
      <Button title={old ? "Save" : "Add account"} onPress={save} />
      {old && !cashew ? <Button title="Remove account" variant="ghost" onPress={remove} /> : null}
    </>
  );
}
