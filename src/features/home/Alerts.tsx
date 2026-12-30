import { FoldCard, Txt } from "@/components/ui";
import type { BudgetMonth } from "@/core/types";
import { getInsights } from "@/data/planner";
import { listAllowances } from "@/data/recurring";
import { allowanceAlerts, bucketAlerts, bucketStatsFor, insightAlerts } from "@/lib/alerts";
import { useData } from "@/store";

/** Budgets, limits and habits that need a look, folded until tapped. Shows nothing when all is well. */
export function Alerts({ months, month, forecast }: { months: BudgetMonth[]; month: BudgetMonth; /** The month's likely cost is on the page. */ forecast: boolean }) {
  const alerts = useData(
    (db, now) => {
      const id = String(month.id);
      const found = getInsights(months, now);
      // The simple pace counts rent paid on day 1 for every day, and would contradict the forecast above it.
      const insights = forecast && found ? { ...found, pace: null } : found;
      const buckets = month.budget > 0 ? bucketAlerts(bucketStatsFor(month), month.days, month.days_left, id) : [];
      return [...buckets, ...allowanceAlerts(listAllowances(db, now), id), ...insightAlerts(insights)];
    },
    [months, month, forecast],
  );
  if (!alerts.length) return null;
  const sorted = [...alerts].sort((a, b) => Number(b.level === "over") - Number(a.level === "over"));
  const shown = sorted.slice(0, 5);
  return (
    <FoldCard title="Be careful" note={shown.length === 1 ? "1 thing to look at" : `${shown.length} things to look at`} noteColor={shown[0].level === "over" ? "destructive" : "mutedText"}>
      {shown.map((a) => <Txt key={a.key} color={a.level === "over" ? "destructive" : "foreground"}>{a.text}</Txt>)}
    </FoldCard>
  );
}
