/** Who owes you and whom you owe. Everything here comes from lent and borrowed entries. */
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Button, Card, Row, Screen, Txt } from "@/components/ui";
import type { Loan } from "@/core/types";
import { listLoans } from "@/data/entries";
import { SETTLE, SettleSheet } from "@/features/SettleLoan";
import { formatNPR, formatShortDate } from "@/lib/format";
import { useData } from "@/store";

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
              <Txt kind="small" color="mutedText"><Txt kind="small" amount color="loan">{formatNPR(l.amount)}</Txt> · since {formatShortDate(l.since)}</Txt>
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
      {part("lent", "People owe you", "Nobody owes you anything.", SETTLE.lent, "I lent money")}
      {part("borrowed", "You owe people", "You owe nobody anything.", SETTLE.borrowed, "I borrowed money")}
      <Txt kind="small" color="mutedText">Lending is not spending and borrowing is not income. Loans with interest, such as from a bank, belong under Planner, Debts.</Txt>
      <SettleSheet loan={settling} onClose={() => setSettling(null)} />
    </Screen>
  );
}
