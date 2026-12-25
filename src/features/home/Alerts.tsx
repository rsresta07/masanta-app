import { Card, Txt } from "@/components/ui";
import type { BudgetMonth } from "@/core/types";
import { getInsights } from "@/data/planner";
import { listAllowances } from "@/data/recurring";
import { allowanceAlerts, bucketAlerts, bucketStatsFor, insightAlerts } from "@/lib/alerts";
import { useData } from "@/store";

/** Budgets, limits and habits that need a look. Shows nothing when all is well. */
export function Alerts({ months, month }: { months: BudgetMonth[]; month: BudgetMonth }) {
  const alerts = useData(
    (db, now) => {
      const id = String(month.id);
      const buckets = month.budget > 0 ? bucketAlerts(bucketStatsFor(month), month.days, month.days_left, id) : [];
      return [...buckets, ...allowanceAlerts(listAllowances(db, now), id), ...insightAlerts(getInsights(months, now))];
    },
    [months, month],
  );
  if (!alerts.length) return null;
  const sorted = [...alerts].sort((a, b) => Number(b.level === "over") - Number(a.level === "over"));
  return (
    <Card title="Worth a look">
      {sorted.slice(0, 5).map((a) => <Txt key={a.key} color={a.level === "over" ? "destructive" : "foreground"}>{a.text}</Txt>)}
    </Card>
  );
}
