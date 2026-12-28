import { useRouter } from "expo-router";
import { ScrollView, View } from "react-native";
import { Button, Card, Txt } from "@/components/ui";
import type { AccountBalance } from "@/core/types";
import { formatMoney, heldIn, totalInNPR, type Rates } from "@/lib/currency";
import { formatNPR } from "@/lib/format";
import { space, useColors } from "@/theme";

/** The money to spend, then the accounts in a row to swipe: savings last, empty ones after the rest of their kind. Hidden ones still count in the total. */
export function Accounts({ accounts, rates }: { accounts: AccountBalance[]; rates: Rates }) {
  const c = useColors();
  const router = useRouter();
  const shown = accounts.filter((a) => !a.hidden).sort((a, b) => Number(!!a.savings) - Number(!!b.savings) || Number(heldIn(b) !== 0) - Number(heldIn(a) !== 0));
  const spend = accounts.filter((a) => !a.savings);
  const { total, missing } = totalInNPR(spend, rates);
  if (!accounts.length) {
    return (
      <Card title="Accounts">
        <Txt color="mutedText">No accounts yet. Add your bank, your wallet or your cash.</Txt>
        <Button small variant="secondary" title="Add an account" onPress={() => router.push("/accounts")} />
      </Card>
    );
  }
  const tile = { borderRadius: 20, padding: space.lg, gap: 2 };
  return (
    <View style={{ gap: space.md }}>
      <View style={[tile, { backgroundColor: c.primary }]}>
        <Txt kind="small" color="onPrimary" style={{ opacity: 0.85 }}>{spend.length < accounts.length ? "Money to spend" : "All accounts"}</Txt>
        <Txt kind="title" amount color="onPrimary">{formatNPR(total)}</Txt>
        {missing.length ? <Txt kind="small" color="onPrimary">Without {missing.join(", ")}: refresh the rates in Settings.</Txt> : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.lg }} contentContainerStyle={{ gap: space.md, paddingHorizontal: space.lg }}>
        {shown.map((a) => (
          <View key={a.account} style={[tile, { minWidth: 136, backgroundColor: c.card }]}>
            <Txt kind="small" color="mutedText" lines={1}>{a.savings ? `${a.account} · savings` : a.account}</Txt>
            <Txt amount lines={1}>{formatMoney(heldIn(a), a.currency)}</Txt>
            {a.in_goals ? <Txt kind="small" color="mutedText">{a.amount ? `${formatMoney(a.in_goals, a.currency)} for goals` : "all for goals"}</Txt> : null}
          </View>
        ))}
      </ScrollView>
      <Button small variant="secondary" title="Edit accounts" onPress={() => router.push("/accounts")} />
    </View>
  );
}
