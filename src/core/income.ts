/** Pay is steady and moves in steps, so it is read off, not averaged. Port of `xlsx/income.go`. */
import type { MonthSheet } from "./predict";
import { sum, tail } from "./num";

const SAME = 0.1; // within 10% is the same pay
const RAISE_MAX = 1.5; // more than this in one month is a bonus, not a raise
const SIDE = 0.1; // smaller than this share of the main source is odd money

const near = (a: number, b: number) => Math.abs(a - b) <= SAME * Math.max(a, b);

function payLevel(months: number[]): [level: number, steady: boolean] {
  const vals = tail(months, 6);
  const n = vals.length;
  if (n === 0 || (n >= 3 && vals[n - 1] <= 0 && vals[n - 2] <= 0)) return [0, false];
  const paid = vals.filter((v) => v > 0).reverse(); // newest first
  for (let i = 0; i < paid.length; i++) {
    if (!paid.some((w, j) => j !== i && near(paid[i], w))) continue;
    if (i > 0 && paid[0] > paid[i] && paid[0] <= paid[i] * RAISE_MAX) return [paid[0], true];
    return [paid[i], true];
  }
  if (!paid.length) return [0, false];
  paid.sort((a, b) => a - b);
  return [paid[(paid.length - 1) >> 1], false];
}

export function expectedIncome(months: MonthSheet[], current: MonthSheet | undefined): [number, boolean] {
  const totals = months.map((m) => m.income);
  let named = months.length > 0;
  const sources = new Map<string, number[]>();
  const series = (name: string) => {
    if (!sources.has(name)) sources.set(name, months.map(() => 0));
    return sources.get(name)!;
  };
  months.forEach((m, i) => {
    if (m.income > 0 && !Object.keys(m.incomes).length && i >= months.length - 6) named = false;
    for (const [name, v] of Object.entries(m.incomes)) series(name)[i] = v;
  });
  const level = (vals: number[], now: number): [number, boolean] => {
    const usual = payLevel(vals);
    return now <= 0 || now < usual[0] * (1 - SAME) ? usual : payLevel([...vals, now]);
  };
  if (!named) return level(totals, current?.income ?? 0);
  for (const name of Object.keys(current?.incomes ?? {})) series(name);

  const pays = [...sources].map(([name, vals]) => level(vals, current?.incomes[name] ?? 0)).filter(([a]) => a > 0);
  const top = Math.max(0, ...pays.filter(([, steady]) => steady).map(([a]) => a));
  if (top === 0) return payLevel(totals);
  return [sum(pays.filter(([a, steady]) => steady && a >= top * SIDE).map(([a]) => a)), true];
}
