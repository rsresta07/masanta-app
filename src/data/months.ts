/** The months of the chosen calendar: created on their own, carrying balances over. Port of `cmd/month_sync.go`. */
import { localDay, monthLabel, monthOfDay, monthRange, toDay, toISO } from "../core/bs";
import { clean, round2, sum } from "../core/num";
import { SAVINGS } from "../core/predict";
import type { AccountBalance, BudgetMonth, CategoryExpense, IncomeItem } from "../core/types";
import { BUCKET_ORDER } from "../lib/buckets";
import { BASE_CURRENCY, convert, normaliseCurrency, toNPR } from "../lib/currency";
import { accountPrefs } from "./accounts";
import { UserError, type Db } from "./db";
import { moveGoal } from "./goals";
import { getRates } from "./rates";
import { applyRecurring } from "./recurring";
import { getSetting, isCaptureOn } from "./schema";

const MAX_BACKFILL = 24;
const DEFAULT_ACCOUNTS = ["Cash", "eSewa", "LSL", "PCBL", "Khalti", "GFIL"];

export const currentMonth = (now: Date) => monthOfDay(localDay(now));
export const monthStart = (m: number) => toISO(monthRange(m)[0]);
export const validBucket = (b: string) => (BUCKET_ORDER as readonly string[]).includes(b);

type MonthRow = Pick<BudgetMonth, "id" | "name" | "start_date" | "end_date" | "starting_balance" | "total_net_income" | "budget" | "goal_fundamentals_pct" | "goal_fun_pct" | "goal_future_pct" | "lent">;

/** Every month, newest first, with its lines. */
export function loadMonths(db: Db, now: Date): BudgetMonth[] {
  const rows = db.all<MonthRow>(`SELECT id, name, start_date, end_date, starting_balance, total_net_income, budget,
    goal_fundamentals_pct, goal_fun_pct, goal_future_pct, lent FROM months ORDER BY start_date DESC`);
  const group = <T extends { month_id: number }>(list: T[]) => {
    const out = new Map<number, T[]>();
    for (const r of list) {
      if (!out.has(r.month_id)) out.set(r.month_id, []);
      out.get(r.month_id)!.push(r);
    }
    return out;
  };
  const incomes = group(db.all<IncomeItem & { month_id: number }>(`SELECT month_id, source, amount FROM month_incomes ORDER BY source`));
  const expenses = group(db.all<CategoryExpense & { month_id: number }>(`SELECT month_id, category, bucket, amount FROM month_expenses ORDER BY bucket, category`));
  const accounts = group(db.all<AccountBalance & { month_id: number }>(`SELECT month_id, account, amount, currency, start_amount FROM month_accounts ORDER BY account`));
  const today = localDay(now);
  const prefs = accountPrefs(db);
  const saving = new Set(prefs.filter((p) => p.savings).map((p) => p.account.toLowerCase()));
  const hidden = new Set(prefs.filter((p) => p.hidden).map((p) => p.account.toLowerCase()));
  const rates = getRates(db);
  const npr = (a: AccountBalance) => toNPR(a.amount, a.currency, rates) ?? 0;
  const kept = db.all<{ account: string; amount: number }>(`SELECT account, SUM(amount) AS amount FROM goal_places GROUP BY account`);
  const inGoals = (a: AccountBalance) => convert(kept.find((k) => k.account.toLowerCase() === a.account.toLowerCase())?.amount ?? 0, BASE_CURRENCY, a.currency, rates) ?? 0;
  const isNow = (m: MonthRow) => today >= toDay(m.start_date) && today <= toDay(m.end_date);
  return rows.map((m, i) => {
    const mineAccounts = (accounts.get(m.id) ?? []).map((a) => ({ ...a, savings: saving.has(a.account.toLowerCase()), hidden: hidden.has(a.account.toLowerCase()), ...(isNow(m) && inGoals(a) ? { in_goals: round2(inGoals(a)) } : {}) }));
    const set = mineAccounts.filter((a) => a.savings);
    // The start is what the month before ended with; an account it did not have counts as unchanged.
    const before = accounts.get(rows[i + 1]?.id ?? 0) ?? [];
    const atStart = set.map((a) => npr(typeof a.start_amount === "number" ? { ...a, amount: a.start_amount } : before.find((b) => b.account.toLowerCase() === a.account.toLowerCase()) ?? a));
    const start = toDay(m.start_date);
    const end = toDay(m.end_date);
    const mine = expenses.get(m.id) ?? [];
    const days = end - start + 1;
    return {
      ...m,
      incomes: incomes.get(m.id) ?? [],
      expenses: mine,
      accounts: mineAccounts,
      set_aside_start: round2(sum(atStart)),
      set_aside: round2(sum(set.map(npr))),
      days,
      days_left: today < start ? days : today > end ? 0 : end - today + 1,
      is_current: today >= start && today <= end,
      closing_balance: round2(m.starting_balance + m.total_net_income - sum(mine.map((e) => e.amount)) - m.lent),
    };
  });
}

const closingBalance = (db: Db, id: number) =>
  round2(
    db.get<{ v: number }>(
      `SELECT starting_balance + total_net_income - lent - COALESCE((SELECT SUM(amount) FROM month_expenses WHERE month_id = months.id), 0) AS v FROM months WHERE id = ?`,
      id,
    )?.v ?? 0,
  );

/**
 * Adds a month that starts with what the one before it left. Call inside a transaction.
 * When it `follows` Cashew no bills are added: the next export says what was really paid.
 */
function insertMonth(db: Db, m: number, follows = false): number {
  const [start, end] = monthRange(m).map(toISO);
  const prev = db.get<MonthRow>(`SELECT * FROM months WHERE start_date < ? ORDER BY start_date DESC LIMIT 1`, start);
  const { id } = db.run(
    `INSERT INTO months (name, start_date, end_date, starting_balance, budget, goal_fundamentals_pct, goal_fun_pct, goal_future_pct, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    monthLabel(m), start, end, prev ? closingBalance(db, prev.id) : 0, prev?.budget ?? 0,
    prev?.goal_fundamentals_pct ?? 40, prev?.goal_fun_pct ?? 40, prev?.goal_future_pct ?? 20,
    follows ? "cashew" : "",
  );
  if (prev) db.run(`INSERT INTO month_accounts (month_id, account, amount, currency) SELECT ?, account, amount, currency FROM month_accounts WHERE month_id = ?`, id, prev.id);
  if (!db.get(`SELECT 1 FROM month_accounts WHERE month_id = ?`, id)) {
    for (const a of DEFAULT_ACCOUNTS) db.run(`INSERT INTO month_accounts (month_id, account) VALUES (?, ?)`, id, a);
  }
  // While payments are captured, a bill waits to be checked on its day instead: `data/captured.ts`.
  if (!follows && !isCaptureOn(db)) applyRecurring(db, id, m);
  return id;
}

/** Makes sure there is a month for today, filling the gap since the app was last opened. */
export function ensureMonths(db: Db, now: Date) {
  const current = currentMonth(now);
  const latest = db.get<{ start_date: string }>(`SELECT start_date FROM months ORDER BY start_date DESC LIMIT 1`);
  let next = latest ? monthOfDay(toDay(latest.start_date)) + 1 : current;
  next = Math.max(next, current - MAX_BACKFILL + 1);
  if (next > current) return;
  const follows = getSetting(db, "cashew-auto") === "1" && !!db.get(`SELECT 1 FROM entries WHERE external_id LIKE 'cashew:%'`);
  db.tx(() => {
    for (let m = next; m <= current; m++) insertMonth(db, m, follows);
  });
}

/** Months that can still be added: gaps in the last 18 months, and next month. */
export function missingMonths(db: Db, now: Date): number[] {
  const have = new Set(db.all<{ name: string }>(`SELECT name FROM months`).map((m) => m.name));
  const current = currentMonth(now);
  return Array.from({ length: 20 }, (_, i) => current + 1 - i).filter((m) => !have.has(monthLabel(m)));
}

export const createMonth = (db: Db, m: number) => db.tx(() => insertMonth(db, m));

export type MonthUpdate = Pick<BudgetMonth, "starting_balance" | "total_net_income" | "budget" | "goal_fundamentals_pct" | "goal_fun_pct" | "goal_future_pct" | "incomes" | "expenses" | "accounts">;

/** Saves a month edited by hand. Savings lines move the goal of the same name by the change. */
export function updateMonth(db: Db, id: number, u: MonthUpdate) {
  const pcts = [u.goal_fundamentals_pct, u.goal_fun_pct, u.goal_future_pct];
  if (!(u.budget >= 0)) throw new UserError("The budget can't be below 0.");
  if (pcts.some((p) => !(p >= 0 && p <= 100)) || Math.abs(sum(pcts) - 100) > 0.01) throw new UserError("Needs, wants and savings must add up to 100%.");

  // Two lines with the same name become one, so no money is lost to a duplicate.
  const incomes = new Map<string, IncomeItem>();
  for (const i of u.incomes) {
    const source = clean(i.source);
    if (!source || !(i.amount >= 0)) continue;
    const cur = incomes.get(source.toLowerCase());
    if (cur) cur.amount += i.amount;
    else incomes.set(source.toLowerCase(), { source, amount: i.amount });
  }
  const expenses = new Map<string, CategoryExpense>();
  for (const e of u.expenses) {
    const category = clean(e.category);
    if (!category || !Number.isFinite(e.amount) || (e.amount < 0 && e.bucket !== SAVINGS) || !validBucket(e.bucket)) continue;
    const key = `${category.toLowerCase()}|${e.bucket}`;
    const cur = expenses.get(key);
    if (cur) cur.amount += e.amount;
    else expenses.set(key, { category, bucket: e.bucket, amount: e.amount });
  }
  const accounts = new Map<string, AccountBalance>();
  for (const a of u.accounts) {
    const account = clean(a.account);
    if (!account || accounts.has(account.toLowerCase())) continue;
    const currency = normaliseCurrency(a.currency);
    if (currency !== BASE_CURRENCY && !db.get(`SELECT 1 FROM rates WHERE currency = ?`, currency)) {
      throw new UserError(`There is no exchange rate for ${currency} yet. Refresh the rates in Settings while online.`);
    }
    accounts.set(account.toLowerCase(), { account, amount: a.amount, currency });
  }
  const income = incomes.size ? sum([...incomes.values()].map((i) => i.amount)) : u.total_net_income;
  if (!(income >= 0)) throw new UserError("Income can't be below 0.");

  db.tx(() => {
    const month = db.get<{ start_date: string }>(`SELECT start_date FROM months WHERE id = ?`, id);
    if (!month) throw new UserError("That month no longer exists.");
    db.run(
      `UPDATE months SET starting_balance = ?, total_net_income = ?, budget = ?, goal_fundamentals_pct = ?, goal_fun_pct = ?, goal_future_pct = ?, source = '' WHERE id = ?`,
      round2(u.starting_balance), round2(income), round2(u.budget), ...pcts, id,
    );
    const change = new Map<string, number>();
    for (const o of db.all<CategoryExpense>(`SELECT category, amount FROM month_expenses WHERE month_id = ? AND bucket = ?`, id, SAVINGS)) {
      change.set(o.category.toLowerCase(), -o.amount);
    }
    for (const e of expenses.values()) {
      if (e.bucket === SAVINGS) change.set(e.category.toLowerCase(), (change.get(e.category.toLowerCase()) ?? 0) + e.amount);
    }
    for (const [name, delta] of change) moveGoal(db, name, month.start_date, delta, "deposit");

    const starts = new Map(db.all<{ account: string; start_amount: number | null }>(`SELECT account, start_amount FROM month_accounts WHERE month_id = ?`, id).map((a) => [a.account.toLowerCase(), a.start_amount]));
    for (const t of ["month_incomes", "month_expenses", "month_accounts"]) db.run(`DELETE FROM ${t} WHERE month_id = ?`, id);
    for (const i of incomes.values()) db.run(`INSERT INTO month_incomes (month_id, source, amount) VALUES (?, ?, ?)`, id, i.source, round2(i.amount));
    for (const e of expenses.values()) db.run(`INSERT INTO month_expenses (month_id, category, bucket, amount) VALUES (?, ?, ?, ?)`, id, e.category, e.bucket, round2(e.amount));
    for (const a of accounts.values()) db.run(`INSERT INTO month_accounts (month_id, account, amount, currency, start_amount) VALUES (?, ?, ?, ?, ?)`, id, a.account, round2(a.amount), a.currency, starts.get(a.account.toLowerCase()) ?? null);
  });
}

/** Sets a month's start to what the month before it left, after correcting that earlier month. */
export function syncCarryOver(db: Db, id: number) {
  const prev = db.get<{ id: number }>(`SELECT id FROM months WHERE start_date < (SELECT start_date FROM months WHERE id = ?) ORDER BY start_date DESC LIMIT 1`, id);
  if (!prev) throw new UserError("There is no earlier month to carry over from.");
  db.run(`UPDATE months SET starting_balance = ?, source = '' WHERE id = ?`, closingBalance(db, prev.id), id);
}


