import { View } from "react-native";
import { Toggle, Txt } from "@/components/ui";
import type { AccountBalance } from "@/core/types";
import { formatMoney, heldIn } from "@/lib/currency";

/** One switch per account: on is money to spend, off is savings. */
export function AccountToggles({ accounts, onChange }: { accounts: AccountBalance[]; onChange: (account: string, savings: boolean) => void }) {
  return accounts.map((a) => (
    <View key={a.account}>
      <Toggle label={a.account} value={!a.savings} onChange={(spend) => onChange(a.account, !spend)} />
      <Txt kind="small" color="mutedText"><Txt kind="small" amount color="mutedText">{formatMoney(heldIn(a), a.currency)}</Txt> · {a.savings ? "savings" : "money to spend"}{a.in_goals ? `, ${a.amount > 0 ? formatMoney(a.in_goals, a.currency) : "all"} of it for goals` : ""}</Txt>
    </View>
  ));
}
