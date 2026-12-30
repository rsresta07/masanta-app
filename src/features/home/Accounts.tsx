import { useRouter } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";
import { Pencil } from "@/components/icons";
import { Button, Card, Txt } from "@/components/ui";
import type { AccountBalance } from "@/core/types";
import { formatMoney, heldIn } from "@/lib/currency";
import { space, useColors } from "@/theme";

/** The accounts in a row to swipe, each with what it holds: savings last, empty ones after the rest of their kind. The button to edit them ends the row. */
export function Accounts({ accounts }: { accounts: AccountBalance[] }) {
  const c = useColors();
  const router = useRouter();
  const shown = accounts.filter((a) => !a.hidden).sort((a, b) => Number(!!a.savings) - Number(!!b.savings) || Number(heldIn(b) !== 0) - Number(heldIn(a) !== 0));
  if (!accounts.length) {
    return (
      <Card title="Accounts">
        <Txt color="mutedText">No accounts yet. Add your bank, your wallet or your cash.</Txt>
        <Button small variant="secondary" title="Add an account" onPress={() => router.push("/account")} />
      </Card>
    );
  }
  const tile = { borderRadius: 20, padding: space.lg, gap: 2, justifyContent: "center" } as const;
  return (
    <View style={{ gap: space.sm }}>
      <Txt color="mutedText">Accounts</Txt>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.lg }} contentContainerStyle={{ gap: space.md, paddingHorizontal: space.lg }}>
        {shown.map((a) => (
          <View key={a.account} style={[tile, { minWidth: 136, backgroundColor: c.card }]}>
            <Txt kind="small" color="mutedText" lines={1}>{a.account}</Txt>
            <Txt amount lines={1}>{formatMoney(heldIn(a), a.currency)}</Txt>
          </View>
        ))}
        <Pressable accessibilityRole="button" onPress={() => router.push("/accounts")} style={({ pressed }) => [tile, { flexDirection: "row", alignItems: "center", gap: space.sm, backgroundColor: c.secondary, opacity: pressed ? 0.7 : 1 }]}>
          <Pencil size={18} color={c.primary} />
          <Txt bold color="primary">Edit accounts</Txt>
        </Pressable>
      </ScrollView>
    </View>
  );
}
