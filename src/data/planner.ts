/** Looking ahead and back: debts, net worth, cash flow, tags and unusual spending. Port of `cmd/planner.go` and `cmd/insights.go`. */
import { isDate, localDay, localISO, monthLabel, monthOfDay, monthRange, toDay, toISO } from "../core/bs";
import { clean, mean, round2, sum } from "../core/num";
import { SAVINGS } from "../core/predict";
import type { BudgetMonth, Debt, Insights, TagEntry } from "../core/types";
import { totalInNPR, type Rates } from "../lib/currency";
import { splitExpenses } from "../lib/money";
import { UserError, type Db } from "./db";
import { dueDays, loadRules } from "./recurring";

// ---- debts ----
export const listDebts = (db: Db) => db.all<Debt>(`SELECT id, name, balance, apr, min_payment FROM debts ORDER BY balance DESC, name`);

export function saveDebt(db: Db, d: Omit<Debt, "id">, now: Date) {
  const name = clean(d.name);
  if (!name) throw new UserError("Give the debt a name.");
  if (!(d.balance >= 0) || !(d.apr >= 0) || !(d.min_payment >= 0)) throw new UserError("Amounts can't be below 0.");
  if (d.apr > 200) throw new UserError("That interest rate looks too high. Enter the yearly %.");
  db.tx(() => {
    db.run(`INSERT INTO debts (name, balance, apr, min_payment) VALUES (?, ?, ?, ?) ON CONFLICT (name) DO UPDATE SET balance = excluded.balance, apr = excluded.apr, min_payment = excluded.min_payment`, name, round2(d.balance), d.apr, round2(d.min_payment));
    const { id } = db.get<{ id: number }>(`SELECT id FROM debts WHERE name = ?`, name)!;
    db.run(`INSERT INTO debt_balances (debt_id, month_start, balance) VALUES (?, ?, ?) ON CONFLICT (debt_id, month_start) DO UPDATE SET balance = excluded.balance`, id, toISO(monthRange(monthOfDay(localDay(now)))[0]), round2(d.balance));
  });
}
export const deleteDebt = (db: Db, id: number) => db.run(`DELETE FROM debts WHERE id = ?`, id);

// ---- net worth ----
export interface NetWorthPoint {
  month: string;
  assets: number;
  savings: number;
  debts: number;
  /** Lent minus borrowed, still open at the end of the month. */
  loans: number;
  net: number;
}
/** Up to 12 months, oldest first. Foreign balances use today's rate. */
export function netWorth(db: Db, months: BudgetMonth[], rates: Rates): NetWorthPoint[] {
  const saved = db.get<{ v: number }>(`SELECT COALESCE(SUM(collected_total), 0) AS v FROM goals`)!.v;
  const moves = db.all<{ month_start: string; delta: number }>(`SELECT month_start, delta FROM goal_moves`);
  const started = months.filter((m) => m.is_current || m.days_left === 0).slice(0, 12);
  return started
    .map((m, i) => {
      const { total, missing } = totalInNPR(m.accounts, rates);
      // Income the newest month holds that no account shows yet still belongs to you.
      const unassigned = i === 0 && !missing.length ? Math.max(0, m.closing_balance - total) : 0;
      const savings = Math.max(0, round2(saved - sum(moves.filter((l) => l.month_start > m.start_date).map((l) => l.delta))));
      const debts = db.get<{ v: number }>(
        `SELECT COALESCE(SUM((SELECT balance FROM debt_balances WHERE debt_id = d.id AND month_start <= ? ORDER BY month_start DESC LIMIT 1)), 0) AS v FROM debts d`,
        m.start_date,
      )!.v;
      const assets = round2(total + unassigned);
      const loans = db.get<{ v: number }>(`SELECT COALESCE(SUM(CASE kind WHEN 'lent' THEN amount ELSE -amount END), 0) AS v FROM entries WHERE linked = 1 AND kind IN ('lent', 'borrowed') AND date <= ?`, m.end_date)!.v;
      return { month: m.name, assets, savings, debts, loans: round2(loans), net: round2(assets + savings + loans - debts) };
    })
    .reverse();
}

// ---- cash flow ----
export interface CashEvent {
  date: string;
  name: string;
  kind: "income" | "expense";
  amount: number;
  balance: number;
}
/** Bills and income from today to the end of next month, with the running balance. */
export function cashFlow(db: Db, month: BudgetMonth, rates: Rates, now: Date) {
  const today = localDay(now);
  const end = monthRange(monthOfDay(today) + 1)[1];
  const opening = round2(totalInNPR(month.accounts.filter((a) => !a.savings), rates).total);
  const events = loadRules(db)
    // An entry that repeats and is already added for today is in the balance.
    .flatMap((r) => dueDays(r, r.last_day ? Math.max(today, toDay(r.last_day) + 1) : today, end).map((d): CashEvent => ({ date: toISO(d), name: r.name, kind: r.kind, amount: r.amount, balance: 0 })))
    // Income first on the same day, so payday covers that day's bills.
    .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : Number(b.kind === "income") - Number(a.kind === "income")));
  let balance = opening;
  let lowest = { balance: opening, date: toISO(today) };
  for (const e of events) {
    balance = round2(balance + (e.kind === "income" ? e.amount : -e.amount));
    e.balance = balance;
    if (balance < lowest.balance) lowest = { balance, date: e.date };
  }
  return { opening, until: toISO(end), events, lowest };
}

// ---- tags ----
export const listTags = (db: Db) =>
  db.all<{ tag: string; total: number; count: number; first: string; last: string }>(
    `SELECT tag, ROUND(SUM(amount), 2) AS total, COUNT(*) AS count, MIN(date) AS first, MAX(date) AS last FROM tags GROUP BY tag ORDER BY total DESC, tag`,
  );
export const tagEntries = (db: Db, tag: string) => db.all<TagEntry>(`SELECT id, tag, amount, category, note, date FROM tags WHERE tag = ? ORDER BY date DESC, id DESC`, tag);
export function addTag(db: Db, t: Omit<TagEntry, "id" | "note"> & { note?: string }) {
  const tag = t.tag.trim().replace(/^#/, "").toLowerCase();
  if (!/^[a-z0-9][a-z0-9_-]{0,29}$/.test(tag)) throw new UserError("A tag is 1 to 30 letters, numbers, - or _.");
  if (!(t.amount > 0)) throw new UserError("Enter an amount greater than 0.");
  if (!isDate(t.date)) throw new UserError("Pick a valid date.");
  db.run(`INSERT INTO tags (tag, amount, category, note, date) VALUES (?, ?, ?, ?, ?)`, tag, round2(t.amount), clean(t.category), clean(t.note), t.date);
}
export const deleteTag = (db: Db, id: number) => db.run(`DELETE FROM tags WHERE id = ?`, id);

// ---- unusual spending ----
/** Categories 30% above their usual, and whether the month runs ahead of the last three. */
export function getInsights(months: BudgetMonth[], now: Date): Insights {
  const label = monthLabel(monthOfDay(localDay(now)));
  const out: Insights = { month: label, anomalies: [], pace: null, history_months: 0 };
  const started = months.filter((m) => m.start_date <= localISO(now)).slice(0, 5);
  if (started[0]?.name !== label) return out;
  const byCategory = (m: BudgetMonth) => {
    const map = new Map<string, { name: string; bucket: string; amount: number }>();
    for (const e of m.expenses) {
      if (e.bucket === SAVINGS) continue;
      const k = e.category.toLowerCase();
      map.set(k, { name: e.category, bucket: e.bucket, amount: (map.get(k)?.amount ?? 0) + e.amount });
    }
    return map;
  };
  const past = started.slice(1).filter((m) => splitExpenses(m.expenses).spent > 0).slice(0, 3);
  out.history_months = past.length;
  if (past.length < 2) return out;
  const history = past.map(byCategory);
  for (const [k, cur] of byCategory(started[0])) {
    const seen = history.map((h) => h.get(k)?.amount ?? 0).filter((v) => v > 0);
    const average = mean(seen);
    if (seen.length < 2 || cur.amount < average * 1.3 || cur.amount - average < 500) continue;
    out.anomalies.push({ category: cur.name, bucket: cur.bucket, current: cur.amount, average, pct_over: (cur.amount / average - 1) * 100 });
  }
  out.anomalies.sort((a, b) => b.current - b.average - (a.current - a.average));
  const month = started[0];
  const elapsed = month.days - month.days_left + 1;
  const average = mean(past.map((m) => splitExpenses(m.expenses).spent));
  const projected = (splitExpenses(month.expenses).spent / elapsed) * month.days;
  if (elapsed >= 5 && average > 0 && projected >= average * 1.15) out.pace = { projected, average, pct_over: (projected / average - 1) * 100 };
  return out;
}
