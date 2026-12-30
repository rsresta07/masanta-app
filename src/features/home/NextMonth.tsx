import { Between, Card, Fact, Total, Txt } from "@/components/ui";
import type { BudgetPrediction } from "@/core/types";
import { festivalNote, trustText } from "@/lib/forecast";
import { formatNPR } from "@/lib/format";
import { PredictionBar } from "./PredictionBar";

/** What next month will likely cost, how sure that is, and what it leaves. `amount` when no tile above says the forecast. */
export function NextMonth({ pred, startsIn, amount }: { pred: BudgetPrediction; startsIn: number; amount: boolean }) {
  const total = pred.predicted_total_expense;
  const usual = pred.average_monthly_expense;
  const diff = total - usual;
  const income = pred.predicted_income;
  const trust = trustText(pred);
  const festival = festivalNote(pred);
  return (
    <Card>
      <Between>
        {amount ? <Txt color="mutedText">{pred.next_month} will likely cost</Txt> : <Txt kind="title">{pred.next_month}</Txt>}
        <Txt kind="small" color="mutedText">Starts in {startsIn} {startsIn === 1 ? "day" : "days"}</Txt>
      </Between>
      {amount ? <Txt kind="hero" amount>{formatNPR(total)}</Txt> : null}
      <Txt color="mutedText">
        {Math.abs(diff) < usual * 0.05 ? "About the same as your usual month." : `${formatNPR(Math.abs(diff))} ${diff > 0 ? "more" : "less"} than your usual month.`}
        {pred.planned_total > 0 ? ` It includes ${formatNPR(pred.planned_total)} you planned.` : ""}
      </Txt>
      {festival ? <Txt color="mutedText">{festival}</Txt> : null}
      <PredictionBar low={pred.low_total_expense} high={pred.high_total_expense} likely={total} />
      <Txt color="mutedText">Could be anywhere from {formatNPR(pred.low_total_expense)} to {formatNPR(pred.high_total_expense)}.</Txt>
      <Txt color="mutedText"><Txt bold>{trust.label}.</Txt> {trust.detail}</Txt>
      {income > 0 ? (
        <Total label={income >= total ? "Left to save" : "Short by"} value={formatNPR(Math.abs(income - total))} color={income >= total ? "foreground" : "destructive"}>
          <Fact label="Income" hint={pred.income_steady ? "Same as every month" : "Your usual, it varies"} value={formatNPR(income)} color="primary" />
          <Fact label="Likely spending" value={`- ${formatNPR(total)}`} color="destructive" />
        </Total>
      ) : null}
      {pred.recommended_budget > 0 ? <Txt color="mutedText">A sensible budget for {pred.next_month} is {formatNPR(pred.recommended_budget)}. You set it on the Budget page when the month starts.</Txt> : null}
    </Card>
  );
}
