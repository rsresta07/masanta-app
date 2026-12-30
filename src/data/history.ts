/** What accounts held at the end of each day: worked out backwards from the balances of the months, through the entries. */
import { localDay, toDay, toISO } from "../core/bs";
import { round2 } from "../core/num";
import { SAVINGS } from "../core/predict";
import { pickCurrentMonth, type BudgetMonth, type EntryInput } from "../core/types";
import { BASE_CURRENCY, convert, normaliseCurrency, type Rates } from "../lib/currency";
import type { Db } from "./db";

export interface HeldPoint {
  /** Day number, as in `core/bs.ts`. */
  day: number;
  amount: number;
}
type Moved = Pick<EntryInput, "kind" | "amount" | "date" | "account" | "to_account" | "bucket" | "goal">;

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** What an entry did to one account: to its own money, and to the goal money kept in it. In NPR, except a transfer. */
function effect(e: Moved, account: string): { own: number; goal: number } {
  const here = same(e.account, account);
  if (e.kind === "transfer") return { own: (same(e.to_account, account) ? e.amount : 0) - (here ? e.amount : 0), goal: 0 };
  const change = e.kind === "income" || e.kind === "borrowed" ? e.amount : -e.amount;
  if (e.goal) return { own: 0, goal: here ? change : 0 };
  if (e.kind === "expense" && e.bucket === SAVINGS) return { own: here ? change : 0, goal: same(e.to_account || e.account, account) ? e.amount : 0 };
  return { own: here ? change : 0, goal: 0 };
}

/**
 * One amount a day from `from` until today, for the chosen accounts together. One account is in its own currency,
 * more are in NPR. Days before the first month, or before any of the accounts existed, are left out.
 * Every month ends on the balance it shows, so a balance corrected later never bends the months before it.
 */
export function heldByDay(db: Db, months: BudgetMonth[], rates: Rates, accounts: string[], from: number, now: Date): HeldPoint[] {
  const today = localDay(now);
  const current = pickCurrentMonth(months);
  if (!current || !accounts.length) return [];
  const entries = db.all<Moved>(`SELECT kind, amount, date, account, to_account, bucket, goal FROM entries WHERE linked = 1 AND date >= ? AND (account <> '' OR to_account <> '')`, toISO(from));
  const currencyOf = (name: string) => normaliseCurrency(months.flatMap((m) => m.accounts).find((a) => same(a.account, name))?.currency);
  const sums = new Map<number, number>();
  for (const name of accounts) {
    const currency = currencyOf(name);
    const shown = accounts.length === 1 ? currency : BASE_CURRENCY;
    const own = new Map<number, number>();
    const goal = new Map<number, number>();
    for (const e of entries) {
      const did = effect(e, name);
      const ahead = toDay(e.date) > today;
      if (ahead && e.date > current.end_date) continue;
      const day = ahead ? today : toDay(e.date); // one dated ahead this month is already in the balance of today
      const paidIn = e.kind === "transfer" ? currencyOf(e.account) : BASE_CURRENCY;
      const add = (to: Map<number, number>, v: number) => v && to.set(day, (to.get(day) ?? 0) + (convert(v, paidIn, currency, rates) ?? 0));
      add(own, did.own);
      add(goal, did.goal);
    }
    let kept = current.accounts.find((a) => same(a.account, name))?.in_goals ?? 0;
    for (let day = today, month: BudgetMonth | undefined, left = 0; day >= from; day--) {
      if (!month || day < toDay(month.start_date)) {
        month = months.find((m) => day >= toDay(m.start_date) && day <= toDay(m.end_date));
        left = month?.accounts.find((a) => same(a.account, name))?.amount ?? 0;
      }
      if (month?.accounts.some((a) => same(a.account, name))) {
        const npr = convert(left + Math.max(0, kept), currency, shown, rates);
        if (npr !== null) sums.set(day, (sums.get(day) ?? 0) + npr);
      }
      left -= own.get(day) ?? 0;
      kept -= goal.get(day) ?? 0;
    }
  }
  return [...sums].sort((a, b) => a[0] - b[0]).map(([day, amount]) => ({ day, amount: round2(amount) }));
}
