/** Who owes you and whom you owe. Everything here comes from lent and borrowed entries. */
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { DateField } from "@/components/DateField";
import { AmountField } from "@/components/AmountField";
import { Button, Card, Problem, Row, Screen, Select, Sheet, Txt } from "@/components/ui";
import { localISO } from "@/core/bs";
import { pickCurrentMonth, type Loan } from "@/core/types";
import { addEntries, listLoans } from "@/data/entries";
import { formatMoney } from "@/lib/currency";
import { formatNPR, formatShortDate, parseAmount } from "@/lib/format";
import { change, useData, useWorkspace } from "@/store";

export default function Loans() {
  const router = useRouter();
  const loans = useData(listLoans);
  const [settling, setSettling] = useState<Loan | null>(null);
  const part = (kind: Loan["kind"], title: string, empty: string, action: string, add: string) => {
    const list = loans.filter((l) => l.kind === kind);
    return (
      <Card title={title} note={list.length ? `${formatNPR(list.reduce((s, l) => s + l.amount, 0))} in all` : empty}>
        {list.map((l) => (
          <Row key={l.person}>
            <View style={{ flex: 1 }}>
              <Txt lines={1}>{l.person}</Txt>
              <Txt kind="small" color="mutedText"><Txt kind="small" amount>{formatNPR(l.amount)}</Txt> · since {formatShortDate(l.since)}</Txt>
            </View>
            <Button small variant="secondary" title={action} onPress={() => setSettling(l)} />
          </Row>
        ))}
        <Button small variant="ghost" title={add} onPress={() => router.push({ pathname: "/entry", params: { type: kind } })} />
      </Card>
    );
  };
  return (
    <Screen>
      {part("lent", "People owe you", "Nobody owes you anything.", "Got it back", "I lent money")}
      {part("borrowed", "You owe people", "You owe nobody anything.", "I paid back", "I borrowed money")}
      <Txt kind="small" color="mutedText">Lending is not spending and borrowing is not income. Loans with interest, such as from a bank, belong under Planner, Debts.</Txt>
      <Sheet open={settling !== null} onClose={() => setSettling(null)} title={settling?.kind === "lent" ? `${settling.person} paid you back` : `You paid ${settling?.person ?? ""} back`}>
        {settling ? <Settle key={settling.kind + settling.person} loan={settling} onDone={() => setSettling(null)} /> : null}
      </Sheet>
    </Screen>
  );
}

function Settle({ loan, onDone }: { loan: Loan; onDone: () => void }) {
  const { months, rates } = useWorkspace();
  const accounts = pickCurrentMonth(months)?.accounts ?? [];
  const [amount, setAmount] = useState(String(loan.amount));
  const [account, setAccount] = useState("");
  const [date, setDate] = useState(localISO(new Date()));
  const [error, setError] = useState("");
  const save = () => {
    const value = parseAmount(amount);
    if (!(value > 0)) return setError("Enter an amount greater than 0.");
    const problem = change((db) => void addEntries(db, [{ kind: loan.kind, category: "", name: loan.person, amount: -value, date, account, to_account: "", bucket: "", note: "" }], rates));
    if (problem) setError(problem);
    else onDone();
  };
  return (
    <>
      <AmountField label="How much? (NPR)" value={amount} onChangeText={setAmount} />
      <Select label={loan.kind === "lent" ? "Which account did it go into?" : "Which account did you pay from?"} value={account} options={[{ value: "", label: "No account" }, ...accounts.map((a) => ({ value: a.account, label: `${a.account} (${formatMoney(a.amount, a.currency)})` }))]} onChange={setAccount} />
      <DateField label="When?" value={date} onChange={setDate} />
      <Txt kind="small" color="mutedText">Was it only a part? Enter just that part. The rest stays on the list.</Txt>
      <Problem text={error} />
      <Button title="Save" onPress={save} />
    </>
  );
}
