import { useRouter } from "expo-router";
import { View } from "react-native";
import { Button, Txt } from "@/components/ui";
import type { AccountBalance } from "@/core/types";
import { formatMoney, heldIn, totalInNPR, type Rates } from "@/lib/currency";
import { formatNPR } from "@/lib/format";
import { space, useColors } from "@/theme";

/** The money to spend and every account that holds something, savings last. */
export function Accounts({ accounts, rates }: { accounts: AccountBalance[]; rates: Rates }) {
  const c = useColors();
  const router = useRouter();
  const shown = accounts.filter((a) => heldIn(a) !== 0).sort((a, b) => Number(!!a.savings) - Number(!!b.savings));
  const spend = accounts.filter((a) => !a.savings);
  const { total, missing } = totalInNPR(spend, rates);
  const tile = { borderRadius: 20, padding: space.lg, gap: 2 };
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md }}>
      <View style={[tile, { width: "100%", backgroundColor: c.primary }]}>
        <Txt kind="small" color="onPrimary" style={{ opacity: 0.85 }}>{spend.length < accounts.length ? "Money to spend" : "All accounts"}</Txt>
        <Txt kind="title" amount color="onPrimary">{formatNPR(total)}</Txt>
        {missing.length ? <Txt kind="small" color="onPrimary">Without {missing.join(", ")}: refresh the rates in Settings.</Txt> : null}
      </View>
      {shown.map((a) => (
        <View key={a.account} style={[tile, { flexGrow: 1, flexBasis: "45%", backgroundColor: c.card }]}>
          <Txt kind="small" color="mutedText" lines={1}>{a.savings ? `${a.account} · savings` : a.account}</Txt>
          <Txt amount lines={1}>{formatMoney(heldIn(a), a.currency)}</Txt>
          {a.in_goals ? <Txt kind="small" color="mutedText">{a.amount ? `${formatMoney(a.in_goals, a.currency)} for goals` : "all for goals"}</Txt> : null}
        </View>
      ))}
      <View style={{ width: "100%" }}><Button small variant="secondary" title="Choose or edit accounts" onPress={() => router.push("/accounts")} /></View>
    </View>
  );
}
