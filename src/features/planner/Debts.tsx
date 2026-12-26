import { Pencil, Plus } from "@/components/icons";
import { useState } from "react";
import { View } from "react-native";
import { AmountField } from "@/components/AmountField";
import { Between, Button, Card, confirm, Fact, Field, IconButton, Problem, Row, Sheet, Txt } from "@/components/ui";
import type { Debt } from "@/core/types";
import { deleteDebt, listDebts, saveDebt } from "@/data/planner";
import { simulatePayoff, type Strategy } from "@/lib/debt";
import { formatNPR, parseAmount } from "@/lib/format";
import { change, useData } from "@/store";

const PLANS: { key: Strategy; title: string; note: string }[] = [
  { key: "snowball", title: "Smallest debt first", note: "You finish something soon." },
  { key: "avalanche", title: "Highest interest first", note: "You pay the least interest." },
];

/** What you owe, and two ways to pay it off. */
export function Debts() {
  const debts = useData(listDebts);
  const [edit, setEdit] = useState<Debt | "new" | null>(null);
  const [extra, setExtra] = useState("");
  const more = extra.trim() ? parseAmount(extra) || 0 : 0;
  return (
    <>
      <Card title="What you owe" note={debts.length ? formatNPR(debts.reduce((s, d) => s + d.balance, 0)) : "Tap + to add a loan and see when it is paid off."} right={<IconButton icon={Plus} label="Add a debt" color="primary" onPress={() => setEdit("new")} />}>
        {debts.map((d) => (
          <Between key={d.id}>
            <View style={{ flex: 1 }}>
              <Txt lines={1}>{d.name}</Txt>
              <Txt kind="small" color="mutedText">{d.apr}% a year · at least {formatNPR(d.min_payment)} a month</Txt>
            </View>
            <Row style={{ gap: 0 }}>
              <Txt amount>{formatNPR(d.balance)}</Txt>
              <IconButton icon={Pencil} label={`Edit ${d.name}`} onPress={() => setEdit(d)} />
            </Row>
          </Between>
        ))}
      </Card>
      {debts.some((d) => d.balance > 0) ? (
        <Card title="Two ways to pay it off">
          <AmountField label="Extra you can pay each month (NPR)" value={extra} onChangeText={setExtra} />
          {PLANS.map((p) => {
            const plan = simulatePayoff(debts, more, p.key);
            return (
              <View key={p.key} style={{ gap: 4 }}>
                <Txt bold>{p.title}</Txt>
                <Txt kind="small" color="mutedText">{p.note}</Txt>
                {plan.months === null ? (
                  <Txt color="destructive">These payments never clear it. Pay more each month.</Txt>
                ) : (
                  <>
                    <Fact label="Paid off in" value={`${plan.months} ${plan.months === 1 ? "month" : "months"}`} />
                    <Fact label="Interest you pay" value={formatNPR(plan.totalInterest)} />
                    <Txt kind="small" color="mutedText">Order: {plan.order.join(", then ")}</Txt>
                  </>
                )}
              </View>
            );
          })}
        </Card>
      ) : null}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit === "new" ? "Add a debt" : "Edit debt"}>
        {edit ? <DebtForm debt={edit === "new" ? null : edit} onDone={() => setEdit(null)} /> : null}
      </Sheet>
    </>
  );
}

function DebtForm({ debt, onDone }: { debt: Debt | null; onDone: () => void }) {
  const [name, setName] = useState(debt?.name ?? "");
  const [balance, setBalance] = useState(debt ? String(debt.balance) : "");
  const [apr, setApr] = useState(debt ? String(debt.apr) : "");
  const [min, setMin] = useState(debt ? String(debt.min_payment) : "");
  const [error, setError] = useState("");
  const num = (s: string) => (s.trim() ? parseAmount(s) : 0);
  const save = () => {
    const problem = change((db, now) => saveDebt(db, { name, balance: num(balance), apr: num(apr), min_payment: num(min) }, now));
    if (problem) setError(problem);
    else onDone();
  };
  return (
    <>
      <Field label="What is the loan for?" placeholder="Bike loan" value={name} onChangeText={setName} editable={!debt} />
      <AmountField label="How much do you still owe? (NPR)" value={balance} onChangeText={setBalance} />
      <AmountField label="Interest in % a year" value={apr} onChangeText={setApr} />
      <AmountField label="What you must pay each month (NPR)" value={min} onChangeText={setMin} />
      <Problem text={error} />
      <Button title="Save" onPress={save} />
      {debt ? <Button title="Delete" variant="danger" onPress={() => confirm(`Delete "${debt.name}"?`, "", "Delete", () => { change((db) => deleteDebt(db, debt.id)); onDone(); })} /> : null}
    </>
  );
}
