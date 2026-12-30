import { useRouter } from "expo-router";
import { View } from "react-native";
import { Between, Button, Card, Txt } from "@/components/ui";
import type { BudgetPrediction, HistoryPoint } from "@/core/types";
import { formatNPR } from "@/lib/format";

const FIRST = 5;

/** The finished months that had a forecast, newest first. */
export const pastGuesses = (pred: BudgetPrediction) => pred.history.filter((h) => h.predicted !== null && h.spent > 0).reverse();

export function GuessRows({ rows }: { rows: HistoryPoint[] }) {
  return rows.map((h) => {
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
  });
}

/** Past forecasts next to what was really spent, so it is clear how far to trust them. The older ones are on a page of their own. */
export function TrackRecord({ pred }: { pred: BudgetPrediction }) {
  const router = useRouter();
  const rows = pastGuesses(pred);
  if (!rows.length) return null;
  return (
    <Card title="How good past guesses were" note="What you spent each month, and what the forecast had said.">
      <GuessRows rows={rows.slice(0, FIRST)} />
      {rows.length > FIRST ? <Button small variant="secondary" title="See more" onPress={() => router.push("/guesses")} /> : null}
    </Card>
  );
}
