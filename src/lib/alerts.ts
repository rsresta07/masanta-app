import type { Allowance, BudgetMonth, Insights } from "../core/types";
import { bucketLabel, bucketTargets } from "./buckets";
import { formatNPR } from "./format";

export const SPENDING_BUCKETS = ["Fundamentals", "Fun Bucket"] as const;

export interface BucketStat {
  bucket: string;
  target: number;
  spent: number;
  ratio: number;
}

export interface SpendAlert {
  /** Stable id so a browser notification fires once per level. */
  key: string;
  level: "warn" | "over";
  text: string;
}

export function bucketStatsFor(month: BudgetMonth): BucketStat[] {
  return bucketTargets(month).map(({ bucket, target }) => {
    const spent = month.expenses
      .filter((e) => e.bucket === bucket)
      .reduce((s, e) => s + e.amount, 0);
    return { bucket, target, spent, ratio: target > 0 ? spent / target : 0 };
  });
}

/** Share of the month already gone (0..1), counting today. */
export function elapsedShare(days: number, daysLeft: number): number {
  if (days <= 0) return 1;
  return Math.min(1, Math.max(0, (days - daysLeft + 1) / days));
}

/**
 * 80% and 100% warnings for the spending buckets. Hitting 80% before the month
 * is half over is called out as early, since that is when it is still fixable.
 */
export function bucketAlerts(
  stats: BucketStat[],
  days: number,
  daysLeft: number,
  monthId: string,
): SpendAlert[] {
  const elapsed = elapsedShare(days, daysLeft);
  const out: SpendAlert[] = [];
  for (const b of stats) {
    if (!(SPENDING_BUCKETS as readonly string[]).includes(b.bucket) || b.target <= 0 || b.ratio < 0.8) continue;
    if (b.ratio >= 1) {
      out.push({
        key: `${monthId}:${b.bucket}:100`,
        level: "over",
        text: `You spent ${formatNPR(b.spent - b.target)} more on ${bucketLabel(b.bucket).toLowerCase()} than you planned.`,
      });
    } else {
      const early = elapsed < 0.5;
      out.push({
        key: `${monthId}:${b.bucket}:80`,
        level: "warn",
        text: early
          ? `You already used ${Math.round(b.ratio * 100)}% of your money for ${bucketLabel(b.bucket).toLowerCase()}, and only ${Math.round(elapsed * 100)}% of the month has passed.`
          : `You used ${Math.round(b.ratio * 100)}% of your money for ${bucketLabel(b.bucket).toLowerCase()}.`,
      });
    }
  }
  return out;
}

export function allowanceAlerts(allowances: Allowance[], monthId: string): SpendAlert[] {
  const out: SpendAlert[] = [];
  for (const a of allowances) {
    if (a.available <= 0 && a.spent <= 0) continue;
    const ratio = a.available > 0 ? a.spent / a.available : 2;
    if (ratio >= 1) {
      out.push({
        key: `${monthId}:limit:${a.category.toLowerCase()}:100`,
        level: "over",
        text: `You are ${formatNPR(a.spent - a.available)} over your limit for ${a.category}.`,
      });
    } else if (ratio >= 0.8) {
      out.push({
        key: `${monthId}:limit:${a.category.toLowerCase()}:80`,
        level: "warn",
        text: `You used ${Math.round(ratio * 100)}% of your limit for ${a.category}. ${formatNPR(a.remaining)} is left.`,
      });
    }
  }
  return out;
}

export function insightAlerts(insights: Insights | undefined): SpendAlert[] {
  if (!insights) return [];
  const out: SpendAlert[] = insights.anomalies.map((a) => ({
    key: `${insights.month}:anomaly:${a.category.toLowerCase()}`,
    level: "warn" as const,
    text: `You spent ${formatNPR(a.current)} on ${a.category}. Usually it is ${formatNPR(a.average)}.`,
  }));
  if (insights.pace) {
    out.push({
      key: `${insights.month}:pace`,
      level: "warn",
      text: `At this pace you will spend ${formatNPR(insights.pace.projected)} this month, ${Math.round(insights.pace.pct_over)}% more than usual.`,
    });
  }
  return out;
}
