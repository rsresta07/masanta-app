/** One-time costs nobody can guess from the past: a trip, tax, a wedding. Port of `cmd/planned.go`. */
import { monthLabel, monthOfDay, toDay } from "../core/bs";
import { clean, round2 } from "../core/num";
import { SAVINGS } from "../core/predict";
import type { CategoryExpense, PlannedCost } from "../core/types";
import type { Rates } from "../lib/currency";
import { UserError, type Db } from "./db";
import { insertEntry } from "./entries";
import { currentMonth, monthStart, validBucket } from "./months";

/** Plans not paid yet. After its month a plan is overdue and no longer counted. */
export function listPlanned(db: Db, now: Date): PlannedCost[] {
  const current = currentMonth(now);
  return db.all<Omit<PlannedCost, "month" | "overdue">>(`SELECT id, name, category, bucket, amount, month_start FROM planned WHERE entry_id IS NULL ORDER BY month_start, id`).map((p) => {
    const m = monthOfDay(toDay(p.month_start));
    return { ...p, month: monthLabel(m), overdue: m < current };
  });
}

/** Planned costs that were paid, by the month they were paid in. */
export function paidOneOffs(db: Db): Map<number, CategoryExpense[]> {
  const out = new Map<number, CategoryExpense[]>();
  for (const r of db.all<CategoryExpense & { month_id: number }>(
    `SELECT m.id AS month_id, e.category, e.bucket, e.amount FROM planned p JOIN entries e ON e.id = p.entry_id
     JOIN months m ON e.date BETWEEN m.start_date AND m.end_date WHERE e.linked = 1 AND e.kind = 'expense' AND e.amount > 0`,
  )) out.set(r.month_id, [...(out.get(r.month_id) ?? []), r]);
  return out;
}

export function addPlanned(db: Db, p: { name: string; category: string; bucket: string; amount: number; month: number }, now: Date) {
  const category = clean(p.category);
  const amount = round2(p.amount);
  const current = currentMonth(now);
  if (!category) throw new UserError("Choose a category.");
  if (!validBucket(p.bucket) || p.bucket === SAVINGS) throw new UserError("Choose needs or wants.");
  if (!(amount > 0)) throw new UserError("Enter an amount greater than 0.");
  if (p.month < current || p.month > current + 12) throw new UserError("Pick this month or one of the next twelve.");
  db.run(`INSERT INTO planned (name, category, bucket, amount, month_start) VALUES (?, ?, ?, ?, ?)`, clean(p.name) || category, category, p.bucket, amount, monthStart(p.month));
}

export const deletePlanned = (db: Db, id: number) => db.run(`DELETE FROM planned WHERE id = ? AND entry_id IS NULL`, id);

/** Records the cost as an entry, which takes it off the plan. */
export function payPlanned(db: Db, id: number, pay: { amount: number; date: string; account: string }, rates: Rates) {
  if (!(pay.amount > 0)) throw new UserError("Enter an amount greater than 0.");
  db.tx(() => {
    const p = db.get<PlannedCost>(`SELECT * FROM planned WHERE id = ? AND entry_id IS NULL`, id);
    if (!p) throw new UserError("That plan no longer exists.");
    const entry = insertEntry(db, { kind: "expense", category: p.category, name: p.name, bucket: p.bucket, to_account: "", note: "", ...pay }, rates);
    db.run(`UPDATE planned SET entry_id = ? WHERE id = ?`, entry, id);
  });
}
