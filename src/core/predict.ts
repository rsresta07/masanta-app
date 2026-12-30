/** Next month's forecast. Port of `Predict` in `xlsx/predictor.go`; keep the two in step. */
import { parseLabel } from "./bs";
import { backtest, chooseForecaster, forecastRange, totalForecast, USUAL } from "./forecasters";
import { expectedIncome } from "./income";
import { mean, round, round2, sum, tail } from "./num";
import { FESTIVE, festivalCuts, seasonalFactor, withoutFestivals } from "./season";
import type { BudgetPrediction, CategoryExpense, CategoryPrediction, HistoryPoint } from "./types";

export const SAVINGS = "Future You";
const HISTORY = 13; // months a category's level looks back

/** A month as the forecast sees it. */
export interface MonthSheet {
  month: string;
  /** Money to spend at the start, without the savings accounts. */
  start: number;
  /** The change of the savings accounts in this month. */
  setAside: number;
  income: number;
  budget: number;
  expenses: CategoryExpense[];
  incomes: Record<string, number>;
  /** Share of the festival days in this month. */
  festive: number;
  /** Planned one-time costs paid in this month; they are part of expenses. */
  oneOffs: CategoryExpense[];
}
export interface PredictOptions {
  target: string;
  futurePct: number;
  known: { name: string; bucket: string; income: boolean; amount: number }[];
  current?: MonthSheet;
  planned: CategoryExpense[];
  festive: number;
  festival: string;
  /** How many past months `history` goes back; 6 as in the API. */
  history?: number;
}

export const catKey = (category: string, bucket: string) => `${category.toLowerCase()}|${bucket}`;
const bucketOf = (key: string) => key.slice(key.lastIndexOf("|") + 1);

/** `months` are finished months, oldest first. */
export function predict(months: MonthSheet[], opt: PredictOptions): BudgetPrediction {
  const out: BudgetPrediction = {
    next_month: opt.target, predicted_total_expense: 0, average_monthly_expense: 0, average_monthly_income: 0,
    recommended_budget: 0, category_predictions: [], predicted_savings: 0, months_analyzed: 0, predicted_income: 0,
    income_steady: false, low_total_expense: 0, high_total_expense: 0, accuracy_pct: null, shortfall: 0, history: [],
    festival: opt.festival, festival_extra: 0, festival_left_out: 0, planned_total: 0,
  };
  const planItems = opt.planned.filter((p) => p.bucket !== SAVINGS && p.amount > 0);
  const all = months.filter((m) => m.expenses.length > 0 || m.income > 0);
  const chrono = tail(all, HISTORY);
  const n = chrono.length;
  const skip = all.length - n;
  if (n === 0) {
    // Nothing to learn from yet, but what is planned is known.
    out.category_predictions = planItems.map((p) => {
      const a = round2(p.amount);
      return { category: p.category, bucket: p.bucket, predicted_amount: a, average_amount: 0, last_month_amount: 0, trend: "stable", low: a, high: a, confidence: "high", method: "planned", seasonal_factor: 0, known_bill: false, planned: a, months: 0 };
    });
    const t = round2(sum(planItems.map((p) => p.amount)));
    out.planned_total = out.predicted_total_expense = out.low_total_expense = out.high_total_expense = t;
    return out;
  }

  // One line of monthly amounts per category.
  const series = new Map<string, { category: string; bucket: string; vals: number[] }>();
  const at = (category: string, bucket: string) => {
    const k = catKey(category, bucket);
    if (!series.has(k)) series.set(k, { category, bucket, vals: chrono.map(() => 0) });
    return series.get(k)!;
  };
  const spent = chrono.map(() => 0);
  const saved = chrono.map(() => 0);
  chrono.forEach((m, i) => {
    for (const e of m.expenses) {
      at(e.category, e.bucket).vals[i] += e.amount;
      (e.bucket === SAVINGS ? saved : spent)[i] += e.amount;
    }
    for (const e of m.oneOffs) {
      const v = at(e.category, e.bucket).vals;
      v[i] = Math.max(0, v[i] - e.amount); // a paid one-time cost will not come again
    }
  });

  const addTo = (map: Map<string, number>, k: string, v: number) => map.set(k, (map.get(k) ?? 0) + v);
  const known = new Map<string, number>();
  let knownIncome = 0;
  for (const k of opt.known) {
    if (k.income) {
      knownIncome += k.amount;
      continue;
    }
    at(k.name, k.bucket);
    addTo(known, catKey(k.name, k.bucket), k.amount);
  }
  const planned = new Map<string, number>();
  for (const p of planItems) {
    at(p.category, p.bucket);
    addTo(planned, catKey(p.category, p.bucket), p.amount);
  }

  // What each month cost apart from known bills and one-time costs: the only part that can miss.
  const guessed = all.map(() => 0);
  const festive = all.map((m) => m.festive);
  const byKey = new Map<string, number[]>();
  all.forEach((m, i) => {
    const add = (e: CategoryExpense, sign: number) => {
      const k = catKey(e.category, e.bucket);
      if (known.has(k) || e.bucket === SAVINGS) return;
      if (!byKey.has(k)) byKey.set(k, all.map(() => 0));
      byKey.get(k)![i] += sign * e.amount;
      guessed[i] += sign * e.amount;
    };
    m.expenses.forEach((e) => add(e, 1));
    m.oneOffs.forEach((e) => add(e, -1));
    guessed[i] = Math.max(0, guessed[i]);
  });
  const ordinary = withoutFestivals(guessed, festive);
  const cuts = festivalCuts(byKey, guessed, ordinary, festive);
  const { level, extra } = totalForecast(guessed, festive, opt.festive);
  out.festival_extra = round2(extra);
  out.festival_left_out = round2(mean(tail(guessed, USUAL)) - mean(tail(ordinary, USUAL)));

  const target = parseLabel(opt.target);
  const yearsBack = (y: number) => (target === null ? -1 : all.findIndex((m) => parseLabel(m.month) === target - 12 * y));
  const years: [number, number] = [yearsBack(1), yearsBack(2)];

  const preds: CategoryPrediction[] = [];
  const guesses: { p: CategoryPrediction; key: string; festival: number }[] = [];
  for (const [k, e] of series) {
    const last = e.vals[n - 1];
    const bill = known.get(k);
    let festival = 0;
    if (bill === undefined && e.bucket !== SAVINGS) {
      // Festival months count at their ordinary size.
      e.vals = e.vals.map((v, i) => {
        const cut = Math.min(v, cuts.get(k)?.[i + skip] ?? 0);
        festival += cut;
        return v - cut;
      });
    }
    const usual = mean(tail(e.vals, USUAL));
    const p: CategoryPrediction = {
      category: e.category, bucket: e.bucket, predicted_amount: 0, average_amount: round2(usual), last_month_amount: round2(last),
      trend: "stable", low: 0, high: 0, confidence: "high", method: "recurring bill", seasonal_factor: 0, known_bill: false, planned: 0,
      months: e.vals.filter((v) => v > 0).length,
    };
    if (bill !== undefined) {
      if (bill === 0 && usual === 0) continue;
      p.predicted_amount = p.low = p.high = round2(bill);
      p.known_bill = true;
    } else {
      const f = chooseForecaster(e.vals);
      p.predicted_amount = f.run(e.vals);
      p.method = f.name;
      Object.assign(p, forecastRange(e.vals, f, p.predicted_amount));
      if (e.bucket !== SAVINGS) guesses.push({ p, key: k, festival });
    }
    preds.push(p);
  }

  // The month is forecast as a whole; categories share the difference so the lines add up to the headline.
  const open = guesses.filter((g) => g.p.confidence !== "high");
  const gap = level - sum(guesses.map((g) => g.p.predicted_amount));
  const sumPred = sum(open.map((g) => g.p.predicted_amount));
  const sumUsual = sum(open.map((g) => g.p.average_amount));
  const sumFestival = sum(guesses.map((g) => g.festival));
  for (const { p, key, festival } of guesses) {
    const old = p.predicted_amount;
    if (p.confidence !== "high") {
      if (gap > 0 && sumUsual > 0) p.predicted_amount += (gap * p.average_amount) / sumUsual;
      else if (gap < 0 && sumPred > 0) p.predicted_amount *= Math.max(0, sumPred + gap) / sumPred;
    }
    const vals = byKey.get(key);
    if (vals && opt.festive < FESTIVE) {
      const f = seasonalFactor(vals, guessed, years, level);
      if (f > 0) {
        p.predicted_amount *= f;
        p.seasonal_factor = round2(f);
      }
    }
    if (sumFestival > 0) p.predicted_amount += (extra * festival) / sumFestival;
    else if (sumUsual > 0 && p.confidence !== "high") p.predicted_amount += (extra * p.average_amount) / sumUsual;
    // A share of the difference never lifts the lower end: an occasional category still costs nothing
    // in many months.
    const shift = p.predicted_amount - old;
    p.low = Math.max(0, p.low + Math.min(0, shift));
    p.high += shift;
  }

  const totals: Record<string, number> = {};
  for (const p of preds) {
    const a = planned.get(catKey(p.category, p.bucket)) ?? 0;
    p.planned = round2(a);
    p.predicted_amount += a;
    p.low += a;
    p.high += a;
    if (p.predicted_amount < 1 && !p.known_bill) continue; // faded out
    p.predicted_amount = round2(p.predicted_amount);
    p.low = round2(p.low);
    p.high = round2(p.high);
    const rest = p.predicted_amount - p.planned;
    p.trend = rest > p.average_amount * 1.05 ? "up" : rest < p.average_amount * 0.95 ? "down" : "stable";
    totals[p.bucket] = (totals[p.bucket] ?? 0) + p.predicted_amount;
    out.category_predictions.push(p);
  }
  out.category_predictions.sort((a, b) => b.predicted_amount - a.predicted_amount || (a.category < b.category ? -1 : 1));

  // Savings are money set aside, not spending, so they stay out of the total.
  const total = (totals["Fundamentals"] ?? 0) + (totals["Fun Bucket"] ?? 0);
  const { accuracy, spread, replay } = backtest(guessed, festive, opt.history !== undefined);
  const spending = out.category_predictions.filter((p) => p.bucket !== SAVINGS);
  const [low, high] =
    spread > 0 || accuracy !== null
      ? [Math.max(0, total - 1.28 * spread), total + 1.28 * spread]
      : [Math.max(sum(spending.map((p) => p.low)), total * 0.7), Math.min(sum(spending.map((p) => p.high)), total * 1.3 + 1)];

  let [income, steady] = expectedIncome(chrono, opt.current);
  if (knownIncome > income) [income, steady] = [knownIncome, true]; // a salary rule is a promise
  out.average_monthly_income = round2(mean(tail(chrono.map((m) => m.income), USUAL).filter((v) => v > 0)));
  const base = income > 0 ? income : out.average_monthly_income;

  const back = opt.history ?? 6;
  out.history = chrono.slice(-back).map((m, j): HistoryPoint => {
    const i = Math.max(0, n - back) + j;
    const guess = replay.get(i + skip);
    let predicted: number | null = null;
    if (guess !== undefined) {
      // Known bills and one-time costs were certain, so they count as they were.
      let fixed = sum(m.oneOffs.map((e) => e.amount));
      for (const k of known.keys()) if (bucketOf(k) !== SAVINGS) fixed += series.get(k)!.vals[i];
      predicted = round2(guess + fixed);
    }
    return { month: m.month, spent: round2(spent[i]), saved: round2(saved[i]), income: round2(m.income), predicted };
  });

  const usualSpend = spent.map((v, i) => v - (guessed[i + skip] - ordinary[i + skip]) - sum(chrono[i].oneOffs.map((e) => e.amount)));
  out.predicted_total_expense = round2(total);
  out.low_total_expense = round2(low);
  out.high_total_expense = round2(high);
  out.average_monthly_expense = round2(Math.max(0, mean(tail(usualSpend, USUAL))));
  out.predicted_income = round2(income);
  out.income_steady = steady;
  out.planned_total = round2(sum(planItems.map((p) => p.amount)));
  out.predicted_savings = round2(totals[SAVINGS] ?? 0);
  out.shortfall = base > 0 ? round2(Math.max(0, total - base)) : 0;
  // A little room (5%), but never the part of income meant for savings.
  const room = base > 0 ? Math.min(total * 1.05, base * (1 - opt.futurePct / 100)) : total * 1.05;
  out.recommended_budget = round(room / 100) * 100;
  out.months_analyzed = n;
  out.accuracy_pct = accuracy;
  return out;
}
