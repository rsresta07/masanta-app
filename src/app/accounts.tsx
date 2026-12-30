/** Every account in two groups, money to spend and savings. Adding or changing one is on its own page, `account.tsx`. */
import { useRouter } from "expo-router";
import { Pencil, Plus, QrCode } from "@/components/icons";
import { useState } from "react";
import { View } from "react-native";
import { Button, Card, Fact, IconButton, Line, Row, Screen, Txt } from "@/components/ui";
import { pickCurrentMonth, type AccountBalance } from "@/core/types";
import { followsCashew } from "@/data/cashewSync";
import { listQrs } from "@/data/qrs";
import { QrSheet } from "@/features/QrSheet";
import { formatMoney, heldIn, totalInNPR } from "@/lib/currency";
import { formatNPR } from "@/lib/format";
import { startedWith } from "@/lib/money";
import { useData, useWorkspace } from "@/store";

export default function Accounts() {
  const router = useRouter();
  const { months, rates } = useWorkspace();
  const month = pickCurrentMonth(months);
  const cashew = useData((db) => !!month && followsCashew(db, month.id), [month?.id]);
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
        <Row style={{ gap: 0 }}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Txt lines={1}>{a.account}</Txt>
            {a.in_goals ? <Txt kind="small" color="mutedText">{formatMoney(a.in_goals, a.currency)} for goals</Txt> : null}
            {a.hidden ? <Txt kind="small" color="mutedText">Not shown on Home</Txt> : null}
          </View>
          <Txt amount>{formatMoney(heldIn(a), a.currency)}</Txt>
          <IconButton icon={QrCode} color={hasQr(a.account) ? "primary" : "mutedText"} label={`${hasQr(a.account) ? "Show" : "Add"} the QR of ${a.account}`} onPress={() => setQr(a.account)} />
          <IconButton icon={Pencil} label={`Edit ${a.account}`} onPress={() => router.push({ pathname: "/account", params: { name: a.account } })} />
        </Row>
      </View>
    ));

  return (
    <Screen>
      <Card title="Money to spend" note="Accounts you pay from. They count in what you have left.">
        <Txt kind="hero" amount>{formatNPR(totalInNPR(spend, rates).total)}</Txt>
        <Fact label="You started this month with" value={formatNPR(startedWith(month))} />
        {spend.length ? rows(spend) : <Txt color="mutedText">{month.accounts.length ? "No account here. Tap the pencil of one below to move it here." : "No accounts yet. Add your bank, your wallet or your cash."}</Txt>}
      </Card>
      {savings.length ? (
        <Card title="Savings" note="Accounts you save in. They are left out of what you can spend.">{rows(savings)}</Card>
      ) : null}
      {cashew ? (
        <Txt kind="small" color="mutedText">Cashew keeps these accounts up to date. To add, rename or correct one, do it in Cashew and export again.</Txt>
      ) : (
        <Button title="Add an account" icon={Plus} onPress={() => router.push("/account")} />
      )}
      <Txt kind="small" color="mutedText">The pencil changes an account, also from spending to saving. The square holds its QR code. To move money from one account to another, tap + and choose Transfer.</Txt>
      <QrSheet account={qr} onClose={() => setQr("")} />
    </Screen>
  );
}
