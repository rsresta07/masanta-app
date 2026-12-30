/**
 * Changing between Nepali and English months. Every month is worked out again from what is stored:
 *
 *  - an entry goes to the month of its date;
 *  - what has no date (a bill added for a whole month, a total typed by hand) moves with its month. This month
 *    becomes this month, the one before it the one before, so no month ends up with two rents;
 *  - a balance corrected by hand moves with its month too;
 *  - a balance at the end of a new month is the old one, less what moved in the days between.
 *
 * What is left now, every account and every goal stay as they are. Only the split between months changes.
 */
import { bsIndex, calendar, localDay, monthLabel, monthOfDay, monthRange, setCalendar, toDay, toISO, type Calendar } from "../core/bs";
import { round2, sum } from "../core/num";
import { SAVINGS } from "../core/predict";
import type { AccountBalance, EntryInput } from "../core/types";
import { BASE_CURRENCY, convert, type Rates } from "../lib/currency";
import { keepSafetyCopy } from "./cashewImport";
import { UserError, type Db } from "./db";
import { ensureMonths } from "./months";
import { markLimitsSeen, noticesOn } from "./notices";
import { getRates } from "./rates";
import { applyRecurring, dueDays, loadRules, nextDue } from "./recurring";
import { getSetting, isCaptureOn, saveCalendar, setSetting } from "./schema";

interface OldMonth {
  id: number;
  start_date: string;
  end_date: string;
  starting_balance: number;
  total_net_income: number;
  budget: number;
  goal_fundamentals_pct: number;
  goal_fun_pct: number;
  goal_future_pct: number;
  source: string;
  lent: number;
}
interface Line {
  /** "in" for income, otherwise the bucket. */
  bucket: string;
  name: string;
  amount: number;
}
type Move = { account: string; amount: number };
type Dated = EntryInput & { day: number };

const INCOME = "in";
const low = (s: string) => s.toLowerCase();
const isZero = (n: number) => Math.abs(n) < 0.005;
/** Adds to a number kept in a map. */
const add = <K>(map: Map<K, number>, key: K, n: number) => map.set(key, round2((map.get(key) ?? 0) + n));

/** What an entry did to its month, as `applyEntry` in `data/entries.ts` counts it. */
function effect(e: EntryInput): { lines: Line[]; lent: number } {
  const lines: Line[] = [];
  let cash = 0;
  if (e.kind === "expense") {
    lines.push({ bucket: e.bucket, name: e.category, amount: e.amount });
    cash = -e.amount;
  } else if (e.kind === "income") {
    lines.push({ bucket: INCOME, name: e.category, amount: e.amount });
    cash = e.amount;
  } else if (e.kind !== "transfer") {
    cash = e.kind === "borrowed" ? e.amount : -e.amount;
  }
  const lent = e.kind === "lent" || e.kind === "borrowed" ? -cash : 0;
  if (e.goal) lines.push({ bucket: SAVINGS, name: e.goal, amount: cash });
  return { lines, lent };
}

/** What an entry did to accounts, in each account's own currency. */
function accountMoves(e: EntryInput, currencyOf: (account: string) => string | undefined, rates: Rates): Move[] {
  if (e.goal) return [];
  const move = (account: string, amount: number, from: string): Move[] => {
    const to = currencyOf(account);
    if (!to) return [];
    const v = convert(amount, from, to, rates);
    if (v === null) throw new UserError(`There is no exchange rate for ${account} yet. Refresh the rates in Settings while online.`);
    return [{ account: low(account), amount: round2(v) }];
  };
  if (e.kind === "transfer") {
    const from = currencyOf(e.account) ?? BASE_CURRENCY;
    return [...move(e.account, -e.amount, from), ...move(e.to_account, e.amount, from)];
  }
  return e.account ? move(e.account, e.kind === "income" || e.kind === "borrowed" ? e.amount : -e.amount, BASE_CURRENCY) : [];
}

/** Money got back can land in a month before or after the one it was spent in. A category never goes below zero, so the nearest months share it. */
function levelOut(perMonth: Map<number, number>) {
  for (const [m, v] of [...perMonth].sort((a, b) => a[0] - b[0])) {
    let missing = -v;
    if (missing <= 0) continue;
    const near = [...perMonth.keys()].filter((x) => x !== m).sort((a, b) => Math.abs(a - m) - Math.abs(b - m) || a - b);
    for (const x of near) {
      const take = Math.min(missing, Math.max(0, perMonth.get(x)!));
      add(perMonth, x, -take);
      missing = round2(missing - take);
    }
    perMonth.set(m, missing > 0 ? -missing : 0);
  }
}

/** Moves everything to the months of another calendar, after a safety copy. All or nothing. */
export function changeCalendar(db: Db, to: Calendar, now: Date) {
  const from = calendar();
  if (from === to) return;
  try {
    db.tx(() => {
      ensureMonths(db, now);
      keepSafetyCopy(db, now);
      const today = localDay(now);
      const current = monthOfDay(today, to);
      const shift = current - monthOfDay(today, from);
      moveDueDays(db, to, now);
      const ahead = moveMonths(db, from, to, shift, current);
      const moved = (iso: string) => toISO(monthRange(monthOfDay(toDay(iso), from) + shift, to)[0]);
      for (const p of db.all<{ id: number; month_start: string }>(`SELECT id, month_start FROM planned`)) db.run(`UPDATE planned SET month_start = ? WHERE id = ?`, moved(p.month_start), p.id);
      const owed = db.all<{ debt_id: number; month_start: string; balance: number }>(`SELECT * FROM debt_balances ORDER BY month_start`);
      db.run(`DELETE FROM debt_balances`);
      for (const b of owed) db.run(`INSERT OR REPLACE INTO debt_balances (debt_id, month_start, balance) VALUES (?, ?, ?)`, b.debt_id, moved(b.month_start), b.balance);
      // Bills still to be asked for this month: the new month may end on another day, and the next one brings its own.
      if (Number(getSetting(db, "bills-until")) >= today) setSetting(db, "bills-until", String(monthRange(current, to)[1]));
      saveCalendar(db, to);
      // It exists already, so nothing would add its bills when it starts.
      if (ahead && !isCaptureOn(db) && getSetting(db, "cashew-auto") !== "1") applyRecurring(db, ahead.id, ahead.month);
      ensureMonths(db, now);
      if (noticesOn(db)) markLimitsSeen(db, now); // said already, under the old month's name
    });
  } catch (e) {
    setCalendar(from);
    throw e;
  }
}

/** A bill stays due on the day it is due next: the 1st of Magh becomes the 15th. */
function moveDueDays(db: Db, to: Calendar, now: Date) {
  const today = localDay(now);
  for (const r of loadRules(db)) {
    if (r.frequency === "weekly") continue;
    if (r.frequency === "custom") {
      // It goes on from its next due day; in months of the new calendar from there. The old one is still in use here.
      const due = nextDue(r, now);
      if (due) db.run(`UPDATE recurring SET starts_on = ? WHERE id = ?`, due, r.id);
      continue;
    }
    const [next] = dueDays(r, today, today + 400);
    if (next === undefined) continue;
    const m = monthOfDay(next, to);
    db.run(`UPDATE recurring SET due_day = ?, due_month = ? WHERE id = ?`, next - monthRange(m, to)[0] + 1, r.frequency === "monthly" ? 0 : bsIndex(m) + 1, r.id);
  }
}

/** Returns the last month when it is still to come and only an entry dated ahead made it: its bills are not in it. */
function moveMonths(db: Db, from: Calendar, to: Calendar, shift: number, current: number): { id: number; month: number } | null {
  const rates = getRates(db);
  const old = db.all<OldMonth>(`SELECT * FROM months ORDER BY start_date`).map((m) => ({ ...m, start: toDay(m.start_date), end: toDay(m.end_date), to: monthOfDay(toDay(m.start_date), from) + shift }));
  const read = <T>(sql: string) => {
    const rows = db.all<T & { month_id: number }>(sql);
    return (id: number) => rows.filter((r) => r.month_id === id);
  };
  const incomes = read<{ name: string; amount: number }>(`SELECT month_id, source AS name, amount FROM month_incomes`);
  const expenses = read<Line>(`SELECT month_id, bucket, category AS name, amount FROM month_expenses`);
  const accounts = read<AccountBalance & { start_amount: number | null }>(`SELECT month_id, account, amount, currency, start_amount FROM month_accounts ORDER BY id`);
  const entries = db.all<EntryInput>(`SELECT kind, category, name, amount, date, account, to_account, bucket, note, goal FROM entries WHERE linked = 1 ORDER BY date, id`).map((e): Dated => ({ ...e, day: toDay(e.date) }));

  // Every line, by name and new month.
  const lines = new Map<string, { bucket: string; name: string; per: Map<number, number> }>();
  const lent = new Map<number, number>();
  const extraIncome = new Map<number, number>(); // a total below the sum of its lines; only from an edited backup
  const filled = new Set([current]);
  const put = (l: Line, m: number) => {
    if (isZero(l.amount)) return;
    const key = `${l.bucket}|${low(l.name)}`;
    if (!lines.has(key)) lines.set(key, { bucket: l.bucket, name: l.name, per: new Map() });
    add(lines.get(key)!.per, m, l.amount);
    filled.add(m);
  };
  const goalMoves = new Map<string, Map<number, number>>(); // by goal: what its dated entries moved in each new month
  const goalDated = new Map<string, Map<number, number>>(); // the same by old month, to find what is left over

  for (const m of old) {
    const rest = new Map<string, Line>();
    const count = (l: Line, sign: 1 | -1) => {
      const key = `${l.bucket}|${low(l.name)}`;
      const cur = rest.get(key);
      rest.set(key, { bucket: l.bucket, name: cur?.name ?? l.name, amount: round2((cur?.amount ?? 0) + sign * l.amount) });
    };
    const earned = incomes(m.id);
    for (const i of earned) count({ bucket: INCOME, ...i }, 1);
    const untold = round2(m.total_net_income - sum(earned.map((i) => i.amount)));
    if (untold > 0) count({ bucket: INCOME, name: "Other income", amount: untold }, 1);
    else if (untold < 0) add(extraIncome, m.to, untold);
    for (const e of expenses(m.id)) count(e, 1);
    let lentRest = m.lent;
    for (const e of entries.filter((x) => x.day >= m.start && x.day <= m.end)) {
      const at = monthOfDay(e.day, to);
      const did = effect(e);
      filled.add(at);
      for (const l of did.lines) {
        put(l, at);
        count(l, -1);
        if (l.bucket !== SAVINGS) continue;
        for (const [map, key] of [[goalMoves, at], [goalDated, m.to]] as const) {
          if (!map.has(low(l.name))) map.set(low(l.name), new Map());
          add(map.get(low(l.name))!, key, l.amount);
        }
      }
      if (did.lent) add(lent, at, did.lent);
      lentRest = round2(lentRest - did.lent);
    }
    // What no entry explains has no date, so it moves with its month.
    for (const l of rest.values()) put(l, m.to);
    if (!isZero(lentRest)) {
      add(lent, m.to, lentRest);
      filled.add(m.to);
    }
  }
  for (const l of lines.values()) if (l.bucket !== SAVINGS) levelOut(l.per);

  const first = Math.min(...filled);
  // A month still to come is made when it starts, with its bills, so an empty one is left out.
  const last = Math.max(...filled);
  const months = Array.from({ length: last - first + 1 }, (_, i) => first + i).filter((n) => {
    const [a, b] = monthRange(n, to);
    return filled.has(n) || old.some((m) => m.start <= b && m.end >= a);
  });

  // Where a month did not begin with what the one before it left, a balance was corrected by hand.
  const cashFixes = new Map<number, number>();
  const accountFixes: { account: string; from: number; at: number; start: number; before: number | undefined; jump: number }[] = [];
  /** What entries moved between two days, by account in lower case. */
  const movedIn = (a: number, b: number, rows: AccountBalance[]) => {
    const currency = new Map(rows.map((x) => [low(x.account), x.currency]));
    const out = new Map<string, number>();
    for (const e of entries.filter((x) => x.day >= a && x.day <= b)) for (const v of accountMoves(e, (n) => currency.get(low(n)), rates)) add(out, v.account, v.amount);
    return out;
  };
  let left = 0;
  old.forEach((m, i) => {
    const at = Math.max(first, m.to);
    if (i) add(cashFixes, at, m.starting_balance - left);
    left = round2(m.starting_balance + m.total_net_income - m.lent - sum(expenses(m.id).map((e) => e.amount)));
    const before = i ? accounts(old[i - 1].id) : [];
    const fixed = accounts(m.id).filter((a) => typeof a.start_amount === "number");
    const moved = fixed.length ? movedIn(m.start, m.end, accounts(m.id)) : null;
    for (const a of fixed) {
      const was = before.find((b) => low(b.account) === low(a.account))?.amount;
      // What no entry explains. An entry added later for an earlier day changes this month's end, not `start_amount`.
      const jump = a.amount - (was ?? 0) - (moved!.get(low(a.account)) ?? 0);
      accountFixes.push({ account: low(a.account), from: monthOfDay(m.start, to), at, start: a.start_amount!, before: was, jump });
    }
  });

  db.run(`DELETE FROM months`); // its lines and accounts go with it
  let carried = old[0]?.starting_balance ?? 0;
  let held = new Map<string, number>();
  let ahead: { id: number; month: number } | null = null;
  for (const n of months) {
    const [start, end] = monthRange(n, to);
    const like = old.find((m) => m.to === n) ?? [...old].reverse().find((m) => m.start <= end) ?? old[0];
    const inside = old.filter((m) => m.start <= end && m.end >= start);
    const blank = (m: OldMonth) => !m.total_net_income && !m.lent && !expenses(m.id).length;
    // Cashew may go on updating a month only when nothing in it was changed here.
    const follows = inside.some((m) => m.source === "cashew") && inside.every((m) => m.source === "cashew" || blank(m));
    const mine = [...lines.values()].map((l) => ({ bucket: l.bucket, name: l.name, amount: l.per.get(n) ?? 0 })).filter((l) => !isZero(l.amount));
    const earned = mine.filter((l) => l.bucket === INCOME);
    const spent = mine.filter((l) => l.bucket !== INCOME);
    const income = round2(sum(earned.map((l) => l.amount)) + (extraIncome.get(n) ?? 0));
    const opening = round2(carried + (cashFixes.get(n) ?? 0));
    const { id } = db.run(
      `INSERT INTO months (name, start_date, end_date, starting_balance, total_net_income, budget, goal_fundamentals_pct, goal_fun_pct, goal_future_pct, source, lent) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      monthLabel(n, to), toISO(start), toISO(end), opening, income, like.budget, like.goal_fundamentals_pct, like.goal_fun_pct, like.goal_future_pct, follows ? "cashew" : "", lent.get(n) ?? 0,
    );
    if (n > current && !old.some((m) => m.to === n)) ahead = { id, month: n };
    for (const l of earned) db.run(`INSERT INTO month_incomes (month_id, source, amount) VALUES (?, ?, ?)`, id, l.name, l.amount);
    for (const l of spent) db.run(`INSERT INTO month_expenses (month_id, category, bucket, amount) VALUES (?, ?, ?, ?)`, id, l.name, l.bucket, l.amount);
    carried = round2(opening + income - (lent.get(n) ?? 0) - sum(spent.map((l) => l.amount)));

    // The old month that holds the last day of this one, taken back to that day.
    const until = [...old].reverse().find((m) => m.start <= end) ?? old[0];
    const rows = accounts(until.id);
    const after = movedIn(end + 1, until.end, rows);
    const next = new Map<string, number>();
    for (const a of rows) {
      const key = low(a.account);
      const mineFixes = accountFixes.filter((f) => f.account === key);
      const fixes = mineFixes.filter((f) => f.at === n);
      // The old month reaches back into this one, but its correction counts from the next.
      const early = mineFixes.filter((f) => f.from <= n && f.at > n);
      const amount = round2(a.amount - (after.get(key) ?? 0) - sum(early.map((f) => f.jump)));
      if (isZero(amount) && early.some((f) => f.before === undefined)) continue; // the account did not exist yet
      const before = held.get(key);
      // The first balance an account ever had stays as it was typed.
      const base = fixes[0]?.before === undefined ? 0 : (before ?? fixes[0].before);
      const began = round2(base + sum(fixes.map((f) => f.start - (f.before ?? 0))));
      next.set(key, amount);
      db.run(`INSERT INTO month_accounts (month_id, account, amount, currency, start_amount) VALUES (?, ?, ?, ?, ?)`, id, a.account, amount, a.currency, fixes.length && began !== before ? began : null);
    }
    held = next;
  }
  moveGoalHistory(db, from, to, shift, goalMoves, goalDated);
  return ahead;
}

/** Movements that entries made go to the month of the entry; all others move with their month. */
function moveGoalHistory(db: Db, from: Calendar, to: Calendar, shift: number, byNew: Map<string, Map<number, number>>, byOld: Map<string, Map<number, number>>) {
  const rows = db.all<{ name: string; month_start: string; delta: number; kind: string }>(`SELECT name, month_start, delta, kind FROM goal_moves ORDER BY month_start, id`);
  db.run(`DELETE FROM goal_moves`);
  const insert = (name: string, m: number, delta: number, kind: string) => {
    if (!isZero(delta)) db.run(`INSERT INTO goal_moves (name, month_start, delta, kind) VALUES (?, ?, ?, ?)`, name, toISO(monthRange(m, to)[0]), round2(delta), kind);
  };
  const fromEntries = new Map<string, Map<number, number>>();
  for (const r of rows) {
    const m = monthOfDay(toDay(r.month_start), from) + shift;
    if (r.kind !== "deposit" && r.kind !== "entry") {
      insert(r.name, m, r.delta, r.kind);
      continue;
    }
    if (!fromEntries.has(r.name)) fromEntries.set(r.name, new Map());
    add(fromEntries.get(r.name)!, m, r.delta);
  }
  for (const [name, per] of fromEntries) {
    for (const [m, v] of byOld.get(low(name)) ?? []) add(per, m, -v);
    for (const [m, v] of byNew.get(low(name)) ?? []) add(per, m, v);
    for (const [m, v] of [...per].sort((a, b) => a[0] - b[0])) insert(name, m, v, "deposit");
  }
}
