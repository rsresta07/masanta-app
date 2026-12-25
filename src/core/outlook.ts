/** How the current month will end. Port of `ProjectMonth` in `xlsx/outlook.go`. */
import { round2, sum } from "./num";
import { catKey, SAVINGS, type MonthSheet } from "./predict";
import type { BudgetPrediction, CategoryOutlook, Outlook } from "./types";

const MIN_PACE_DAYS = 5; // before this, spending so far says nothing without history

/** What is spent counts in full; each category then adds its usual share for the days still to come. */
export function projectMonth(m: MonthSheet, usual: BudgetPrediction, days: number, daysLeft: number, futurePct: number): Outlook {
  const elapsed = days - daysLeft + 1;
  const remaining = days > 0 ? (daysLeft - 1) / days : 0; // today counts as gone
  const categories: CategoryOutlook[] = [];
  const spent = sum(m.expenses.filter((e) => e.bucket !== SAVINGS).map((e) => e.amount));
  const saved = m.setAside + sum(m.expenses.filter((e) => e.bucket === SAVINGS).map((e) => e.amount));
  let projected = 0;

  const expected = new Map(
    usual.category_predictions.filter((p) => p.bucket !== SAVINGS).map((p) => [catKey(p.category, p.bucket), p]),
  );
  for (const e of m.expenses) {
    if (e.bucket === SAVINGS) continue;
    const p = expected.get(catKey(e.category, e.bucket));
    expected.delete(catKey(e.category, e.bucket));
    let likely = e.amount;
    if (p) {
      const rest = p.predicted_amount - p.planned;
      // A bill that is already paid is not charged again.
      const paidBill = p.known_bill || (p.confidence === "high" && e.amount >= 0.8 * rest);
      likely = (paidBill ? Math.max(e.amount, rest) : e.amount + rest * remaining) + p.planned;
    }
    categories.push({ category: e.category, bucket: e.bucket, spent: round2(e.amount), usual: p?.average_amount ?? 0, projected: round2(likely) });
    projected += likely;
  }
  for (const p of expected.values()) {
    const likely = p.known_bill ? p.predicted_amount : (p.predicted_amount - p.planned) * remaining + p.planned;
    if (likely < 1) continue;
    categories.push({ category: p.category, bucket: p.bucket, spent: 0, usual: p.average_amount, projected: round2(likely) });
    projected += likely;
  }
  categories.sort((a, b) => b.projected - a.projected || (a.category < b.category ? -1 : 1));

  const haveHistory = usual.months_analyzed > 0 && usual.predicted_total_expense > 0;
  let low = projected;
  let high = projected;
  if (haveHistory) {
    const half = Math.max(0, usual.high_total_expense - usual.predicted_total_expense) * Math.sqrt(remaining);
    low = Math.max(spent, projected - half);
    high = projected + half;
  } else if (elapsed >= MIN_PACE_DAYS && spent > 0) {
    projected = (spent / elapsed) * days;
    low = spent;
    high = projected * 1.3;
  }

  let toCome = round2(Math.max(0, usual.predicted_income - m.income));
  if (toCome < usual.predicted_income * 0.1) toCome = 0;
  const pool = m.start + m.income;
  const keptBack = Math.max(0, (Math.max(0, pool) * futurePct) / 100 - Math.max(0, saved)); // money taken out of savings is not owed back this month
  const planned = usual.planned_total;
  // Pay that has not arrived never counts as safe to spend.
  let safe = pool - spent - saved - keptBack - planned;
  let limit = Math.max(0, pool - saved + (usual.income_steady ? toCome : 0));
  if (m.budget > 0) {
    safe = Math.min(safe, m.budget - spent - planned);
    limit = m.budget;
  }
  safe = Math.max(0, safe);

  const canJudge = limit > 0 && (haveHistory || elapsed >= MIN_PACE_DAYS) && projected > 0;
  const status =
    limit > 0 && spent > limit ? "over" : !canJudge ? "unknown" : projected > limit * 1.02 ? "over" : projected > limit * 0.92 ? "tight" : "good";
  return {
    month: m.month, days, days_elapsed: elapsed, days_left: daysLeft, spent: round2(spent), saved: round2(saved), income: m.income,
    income_to_come: toCome, budget: m.budget, projected: round2(projected), low: round2(low), high: round2(high),
    projected_left: round2(pool - saved - projected), safe_to_spend: round2(safe), safe_per_day: daysLeft > 0 ? round2(safe / daysLeft) : 0,
    kept_back: round2(keptBack), planned, status, limit: round2(limit), categories, festival: usual.festival,
  };
}
