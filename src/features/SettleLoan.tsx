/** Money that came back: saved as an entry of its own, so nothing has to be deleted. */
import { useState } from "react";
import { AmountField } from "@/components/AmountField";
import { DateField } from "@/components/DateField";
import { Button, Problem, Sheet, Txt } from "@/components/ui";
import { localISO } from "@/core/bs";
import { pickCurrentMonth, type Loan } from "@/core/types";
import { addEntries } from "@/data/entries";
import { formatNPR, clockOf, parseAmount } from "@/lib/format";
import { change, useWorkspace } from "@/store";
import { AccountStrip } from "./AccountStrip";

/** What the person says when it is done, on every button that settles a loan. */
export const SETTLE = { lent: "Got it back", borrowed: "I paid it back" } as const;

/** `loan` is all that is open with one person; null keeps the sheet closed. `account` is where the money went from or to. */
export function SettleSheet({ loan, account, onClose }: { loan: Loan | null; account?: string; onClose: () => void }) {
  return (
    <Sheet open={loan !== null} onClose={onClose} title={loan?.kind === "lent" ? `${loan.person} paid you back` : `You paid ${loan?.person ?? ""} back`}>
      {loan ? <Settle key={loan.kind + loan.person} loan={loan} first={account ?? ""} onDone={onClose} /> : null}
    </Sheet>
  );
}

function Settle({ loan, first, onDone }: { loan: Loan; first: string; onDone: () => void }) {
  const { months, rates } = useWorkspace();
  const accounts = pickCurrentMonth(months)?.accounts ?? [];
  const [amount, setAmount] = useState(String(loan.amount));
  const [account, setAccount] = useState(accounts.some((a) => a.account === first) ? first : "");
  const [date, setDate] = useState(localISO(new Date()));
  const [error, setError] = useState("");
  const save = () => {
    const value = parseAmount(amount);
    if (!(value > 0)) return setError("Enter an amount greater than 0.");
    const problem = change((db, now) => void addEntries(db, [{ kind: loan.kind, category: "", name: loan.person, amount: -value, date, time: clockOf(now), account, to_account: "", bucket: "", note: "" }], rates));
    if (problem) setError(problem);
    else onDone();
  };
  return (
    <>
      <AmountField label="How much? (NPR)" value={amount} onChangeText={setAmount} />
      <Txt kind="small" color="mutedText">{formatNPR(loan.amount)} is open with {loan.person} in all. Was it only a part? Enter just that part, and the rest stays open.</Txt>
      <AccountStrip label={loan.kind === "lent" ? "Which account did it go into?" : "Which account did you pay from?"} accounts={accounts} value={account} onChange={setAccount} none="No account" />
      <DateField label="When?" value={date} onChange={setDate} />
      <Problem text={error} />
      <Button title={SETTLE[loan.kind]} onPress={save} />
    </>
  );
}
