import { View } from "react-native";
import { Between, Card, Txt } from "@/components/ui";
import type { BudgetPrediction } from "@/core/types";
import { formatNPR } from "@/lib/format";

/** Past forecasts next to what was really spent, so it is clear how far to trust them. */
export function TrackRecord({ pred }: { pred: BudgetPrediction }) {
  const rows = pred.history.filter((h) => h.predicted !== null && h.spent > 0).reverse();
  if (!rows.length) return null;
  return (
    <Card title="How good past guesses were" note="What you spent each month, and what the forecast had said.">
      {rows.map((h) => {
        const off = Math.round((Math.abs(h.predicted! - h.spent) / h.spent) * 100);
        return (
          <Between key={h.month}>
            <View>
              <Txt>{h.month}</Txt>
              <Txt kind="small" color={off <= 20 ? "primary" : "mutedText"}>{off}% off</Txt>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Txt amount>{formatNPR(h.spent)}</Txt>
              <Txt kind="small" color="mutedText">forecast {formatNPR(h.predicted!)}</Txt>
            </View>
          </Between>
        );
      })}
    </Card>
  );
}
