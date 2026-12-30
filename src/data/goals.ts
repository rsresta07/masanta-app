/** Savings goals and every movement in or out of them. Port of `cmd/goals.go` and `cmd/goal_move.go`. */
import { isDate, localISO, monthLabel, monthOfDay, localDay, monthRange, toISO } from "../core/bs";
import { clean, round2, sum } from "../core/num";
import { SAVINGS } from "../core/predict";
import type { Goal } from "../core/types";
import { formatMoney, normaliseCurrency, toNPR, type Rates } from "../lib/currency";
import { clockOf } from "../lib/format";
import { UserError, type Db } from "./db";
import { insertEntry } from "./entries";

/**
 * Changes a goal by `delta` (never below zero) and writes the movement down, so net worth has a history.
 * A name without a goal is fine: nothing happens.
 */
export function moveGoal(db: Db, name: string, monthStart: string, delta: number, kind: string, account = "") {
  shiftGoal(db, name, monthStart, delta, kind, account, 0);
  settleGoal(db, name, account);
}

/**
 * `moveGoal` for entries. The goal may pass below zero on the way: changing an entry takes the old version out
 * before the new one goes in, and stopping at zero there would lose what the goal already paid for.
 * Always call `settleGoal` afterwards, in the same transaction.
 */
export function shiftGoal(db: Db, name: string, monthStart: string, delta: number, kind: string, account = "", lowest = -Infinity) {
  const g = db.get<{ name: string; collected_total: number }>(`SELECT name, collected_total FROM goals WHERE name = ?`, clean(name));
  if (!g) return;
  const applied = round2(Math.max(lowest, g.collected_total + delta) - g.collected_total);
  if (applied === 0) return;
  db.run(`UPDATE goals SET collected_total = ? WHERE name = ?`, round2(g.collected_total + applied), g.name);
  db.run(`INSERT INTO goal_moves (name, month_start, delta, kind) VALUES (?, ?, ?, ?)`, g.name, monthStart, applied, kind);
  const where = clean(account);
  if (!where) return;
  if (applied > 0) db.run(`INSERT INTO goal_places (goal, account, amount) VALUES (?, ?, ?) ON CONFLICT (goal, account) DO UPDATE SET amount = ROUND(amount + excluded.amount, 2)`, g.name, where, applied);
  else db.run(`UPDATE goal_places SET amount = MAX(0, ROUND(amount + ?, 2)) WHERE goal = ? AND account = ?`, applied, g.name, where);
}

/**
 * Finishes one or more `shiftGoal` calls: refuses a goal that ends below zero, and keeps `goal_places` from
 * adding up to more than the goal holds. What has to go leaves the named account first, then the fullest.
 */
export function settleGoal(db: Db, name: string, account = "") {
  const g = db.get<{ name: string; v: number }>(`SELECT name, collected_total AS v FROM goals WHERE name = ?`, clean(name));
  if (!g) return;
  if (g.v < -0.004) throw new UserError(`There is not enough money in ${g.name}: ${formatMoney(-g.v)} is missing. Some of it may already be used.`);
  const all = placesOf(db, g.name);
  const first = clean(account).toLowerCase();
  let need = round2(sum(all.map((p) => p.amount)) - g.v);
  for (const p of [...all.filter((x) => x.account.toLowerCase() === first), ...all.filter((x) => x.account.toLowerCase() !== first)]) {
    const take = Math.min(need, p.amount);
    if (take <= 0) continue;
    db.run(`UPDATE goal_places SET amount = ROUND(amount - ?, 2) WHERE goal = ? AND account = ?`, take, g.name, p.account);
    need = round2(need - take);
  }
  db.run(`DELETE FROM goal_places WHERE goal = ? AND amount < 0.005`, g.name);
}
const placesOf = (db: Db, goal: string) => db.all<{ account: string; amount: number }>(`SELECT account, amount FROM goal_places WHERE goal = ? ORDER BY amount DESC`, goal);
/** The accounts money was put in from, and what was earned straight into the goal; "" is not known. */
const sourcesOf = (db: Db, goal: string) =>
  db.all<{ account: string; amount: number }>(
    `SELECT CASE WHEN kind = 'income' THEN category ELSE account END AS account, ROUND(SUM(amount), 2) AS amount FROM entries
     WHERE linked = 1 AND amount > 0 AND ((bucket = ? AND category = ?) OR (kind = 'income' AND goal = ?)) GROUP BY 1 ORDER BY 2 DESC`,
    SAVINGS, goal, goal,
  );

const PACE_MONTHS = 3;

export function listGoals(db: Db, now: Date): Goal[] {
  const today = localISO(now);
  const months = db.all<{ id: number; end_date: string }>(`SELECT id, end_date FROM months WHERE start_date <= ? ORDER BY start_date DESC LIMIT 6`, today);
  const finished = months.filter((m) => m.end_date < today);
  const use = (finished.length ? finished : months).slice(0, PACE_MONTHS);
  return db.all<Goal>(`SELECT name, target_amount, collected_total, type, remarks, target_date FROM goals ORDER BY name`).map((g) => {
    const deposited = use.map((m) => db.get<{ v: number }>(`SELECT COALESCE(SUM(amount), 0) AS v FROM month_expenses WHERE month_id = ? AND bucket = ? AND category = ?`, m.id, SAVINGS, g.name)!.v);
    return { ...g, places: placesOf(db, g.name), sources: sourcesOf(db, g.name), pace_months: use.length, monthly_pace: use.length ? round2(deposited.reduce((s, v) => s + v, 0) / use.length) : 0 };
  });
}

export type GoalInput = Pick<Goal, "name" | "target_amount" | "collected_total" | "type" | "remarks" | "target_date">;

export function saveGoal(db: Db, g: GoalInput, now: Date) {
  const name = clean(g.name);
  if (!name) throw new UserError("Give the goal a name.");
  if (!(g.target_amount >= 0) || !(g.collected_total >= 0)) throw new UserError("Amounts can't be below 0.");
  if (g.target_date && !isDate(g.target_date)) throw new UserError("Pick a valid date.");
  db.tx(() => {
    const before = db.get<{ v: number }>(`SELECT collected_total AS v FROM goals WHERE name = ?`, name)?.v ?? 0;
    db.run(
      `INSERT INTO goals (name, target_amount, collected_total, type, remarks, target_date) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (name) DO UPDATE SET target_amount = excluded.target_amount, collected_total = excluded.collected_total,
         type = excluded.type, remarks = excluded.remarks, target_date = excluded.target_date`,
      name, round2(g.target_amount), round2(g.collected_total), g.type || "Need", clean(g.remarks), g.target_date,
    );
    const delta = round2(g.collected_total - before);
    if (delta) db.run(`INSERT INTO goal_moves (name, month_start, delta, kind) VALUES (?, ?, ?, 'manual')`, name, toISO(monthRange(monthOfDay(localDay(now)))[0]), delta);
    if (delta < 0) settleGoal(db, name);
  });
}

export function deleteGoal(db: Db, name: string) {
  db.tx(() => {
    db.run(`DELETE FROM goal_moves WHERE name = ?`, name);
    db.run(`DELETE FROM goals WHERE name = ?`, name);
    db.run(`DELETE FROM goal_places WHERE goal = ?`, name);
  });
}

/**
 * Moves NPR between an account and a goal: the account, the goal and the month sheet change together.
 * `keepIn` is the account that holds the goal's money, or held it when it comes back; without it, `account`.
 */
export function moveGoalMoney(db: Db, req: { goal: string; account: string; amount: number; toGoal: boolean; keepIn?: string }, rates: Rates, now: Date) {
  const amount = round2(req.amount);
  if (!(amount > 0)) throw new UserError("Enter an amount greater than 0.");
  db.tx(() => {
    const month = db.get<{ id: number; start_date: string }>(`SELECT id, start_date FROM months WHERE name = ?`, monthLabel(monthOfDay(localDay(now))))!;
    const acc = db.get<{ id: number; account: string; amount: number; currency: string }>(`SELECT id, account, amount, currency FROM month_accounts WHERE month_id = ? AND account = ?`, month.id, req.account);
    if (!acc) throw new UserError("That account is not in this month.");
    const goal = db.get<{ name: string; collected_total: number }>(`SELECT name, collected_total FROM goals WHERE name = ?`, req.goal);
    if (!goal) throw new UserError("That goal no longer exists.");
    const one = toNPR(1, acc.currency, rates);
    if (!one) throw new UserError(`There is no exchange rate for ${normaliseCurrency(acc.currency)} yet. Refresh the rates in Settings while online.`);
    const inAccount = round2(amount / one);

    if (req.toGoal && inAccount > acc.amount + 0.004) throw new UserError(`${acc.account} holds only ${formatMoney(acc.amount, acc.currency)}.`);
    if (!req.toGoal && amount > goal.collected_total + 0.004) throw new UserError(`${goal.name} holds only ${formatMoney(goal.collected_total)}.`);
    // An entry like any other, so the goal's history shows it. Out of the goal is below 0, not income.
    insertEntry(db, { kind: "expense", category: goal.name, name: "", amount: req.toGoal ? amount : -amount, date: localISO(now), time: clockOf(now), account: acc.account, to_account: req.keepIn ?? "", bucket: SAVINGS, note: "", goal: "" }, rates);
  });
}
