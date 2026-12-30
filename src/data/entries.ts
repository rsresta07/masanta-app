/**
 * Spending, income and transfers. Port of `cmd/entries.go`.
 * The month sheet, account balances and goals all follow from entries, so they change together, here only.
 */
import { isDate } from "../core/bs";
import { clean, round2 } from "../core/num";
import { SAVINGS } from "../core/predict";
import type { Entry, EntryInput, Loan } from "../core/types";
import { BASE_CURRENCY, convert, type Rates } from "../lib/currency";
import type { UsedTitle } from "../lib/titles";
import { UserError, type Db } from "./db";
import { settleGoal, shiftGoal } from "./goals";
import { validBucket } from "./months";
import { keepTypedIncome } from "./recurring";

const MAX = 1e9;

export const isTime = (t: unknown): t is string => typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

/** Returns a tidy entry, or throws what is wrong with it. */
export function checkEntry(input: EntryInput): EntryInput {
  const e: EntryInput = {
    ...input, category: clean(input.category), name: clean(input.name), account: clean(input.account), to_account: clean(input.to_account), goal: clean(input.goal), note: input.note.trim(), amount: round2(input.amount),
  };
  const loan = e.kind === "lent" || e.kind === "borrowed";
  const back = (e.kind === "expense" || loan) && e.amount < 0; // money back lowers the category, or the loan
  if (!(e.amount > 0 || back) || Math.abs(e.amount) > MAX) throw new UserError("Enter an amount greater than 0.");
  if (!isDate(e.date)) throw new UserError("Pick a valid date.");
  if (e.time && !isTime(e.time)) throw new UserError("Pick a valid time.");
  if (e.kind === "transfer") {
    if (!e.account || !e.to_account || e.account.toLowerCase() === e.to_account.toLowerCase()) throw new UserError("Pick two different accounts to move money between.");
    return { ...e, category: "", bucket: "", goal: "", name: e.name || "Transfer" };
  }
  if (loan) {
    if (!e.name) throw new UserError(e.kind === "lent" ? "Enter who you lent it to." : "Enter who you borrowed it from.");
    return { ...e, category: "", bucket: "", to_account: "" };
  }
  if (!e.category) throw new UserError("Choose a category.");
  if (e.kind === "expense" && !validBucket(e.bucket)) throw new UserError("Choose needs, wants or savings.");
  // Only goal money can be kept in another account than it was paid from.
  const keptIn = e.kind === "expense" && e.bucket === SAVINGS && e.to_account.toLowerCase() !== e.account.toLowerCase() ? e.to_account : "";
  return { ...e, to_account: keptIn, goal: e.bucket === SAVINGS ? "" : e.goal, bucket: e.kind === "income" ? "" : e.bucket, name: e.name || e.category };
}

/** The account that holds the goal money of a savings entry: usually the one it was paid from. */
const keptIn = (e: EntryInput) => (e.kind === "expense" && e.bucket === SAVINGS && e.to_account) || e.account;

/** Adds an entry to its month (sign 1) or takes it out again (sign -1). Call inside a transaction, and `settle` at its end. */
function applyEntry(db: Db, e: EntryInput, sign: 1 | -1, rates: Rates) {
  const m = db.get<{ id: number; start_date: string }>(`SELECT id, start_date FROM months WHERE ? BETWEEN start_date AND end_date`, e.date);
  if (!m) throw new UserError("There is no month for that date yet. Add the month first, under Budget.");
  const change = sign * e.amount;
  let cash = 0; // how much the money left in the month changes
  if (e.kind === "expense") {
    const applied = shiftLine(db, "month_expenses", m.id, e.category, e.bucket, change);
    if (sign > 0 && e.amount < 0 && e.bucket !== SAVINGS && Math.abs(applied - change) >= 0.005) {
      throw new UserError(`You can't get back more than you spent on ${e.category} that month. Record it as income instead.`);
    }
    cash = -applied;
    if (e.bucket === SAVINGS) {
      if (sign > 0 && e.to_account) {
        // Without a goal or that account, nothing would remember where the money is.
        if (!db.get(`SELECT 1 FROM goals WHERE name = ?`, e.category)) throw new UserError("Choose a goal to keep the money in another account.");
        if (!db.get(`SELECT 1 FROM month_accounts WHERE month_id = ? AND account = ?`, m.id, e.to_account)) throw new UserError(`There is no account called ${e.to_account} in that month.`);
      }
      shiftGoal(db, e.category, m.start_date, applied, "deposit", keptIn(e));
    }
  } else if (e.kind === "income") {
    keepTypedIncome(db, m.id);
    cash = shiftLine(db, "month_incomes", m.id, e.category, "", change);
    db.run(`UPDATE months SET total_net_income = MAX(0, ROUND(total_net_income + ?, 2)) WHERE id = ?`, cash, m.id);
  } else if (e.kind !== "transfer") {
    cash = e.kind === "borrowed" ? change : -change;
    db.run(`UPDATE months SET lent = ROUND(lent - ?, 2) WHERE id = ?`, cash, m.id);
  }
  if (e.goal) {
    // The goal takes the difference instead of the month's cash; its share of the account changes with it.
    if (sign > 0 && !db.get(`SELECT 1 FROM goals WHERE name = ?`, e.goal)) throw new UserError("That goal no longer exists. Choose another one, or No goal.");
    shiftLine(db, "month_expenses", m.id, e.goal, SAVINGS, cash);
    shiftGoal(db, e.goal, m.start_date, cash, "entry", e.account);
    cash = 0;
  }
  // Later months started from what this one left, so they move by the same amount.
  db.run(
    `UPDATE months SET source = '', starting_balance = ROUND(starting_balance + CASE WHEN start_date > ? THEN ? ELSE 0 END, 2) WHERE start_date >= ?`,
    m.start_date, cash, m.start_date,
  );
  const move = (account: string, amount: number, currency: string) => shiftAccount(db, m, account, amount, currency, sign > 0, rates);
  if (e.goal) return;
  if (e.kind === "transfer") {
    const from = db.get<{ currency: string }>(`SELECT currency FROM month_accounts WHERE month_id = ? AND account = ?`, m.id, e.account)?.currency ?? BASE_CURRENCY;
    move(e.account, -change, from);
    move(e.to_account, change, from);
  } else if (e.account) {
    move(e.account, e.kind === "income" || e.kind === "borrowed" ? change : -change, BASE_CURRENCY);
  }
}

/** Checks the goals that entries touched, once all of them are applied. */
function settle(db: Db, ...entries: EntryInput[]) {
  for (const e of entries) {
    const goal = e.kind === "expense" && e.bucket === SAVINGS ? e.category : e.goal;
    if (goal) settleGoal(db, goal, keptIn(e));
  }
}

/** Only the title, note or time differ, so no total has to move. An entry whose goal or account is gone can then still be corrected. */
const sameMoney = (a: EntryInput, b: EntryInput) =>
  a.kind === b.kind && a.category === b.category && a.bucket === b.bucket && a.amount === b.amount && a.date === b.date && a.account === b.account && a.to_account === b.to_account && (a.goal ?? "") === (b.goal ?? "");

/** Changes one line of a month and returns the change really made: only a savings line goes below zero. */
function shiftLine(db: Db, table: "month_expenses" | "month_incomes", monthId: number, name: string, bucket: string, change: number): number {
  const spending = table === "month_expenses";
  const savings = bucket === SAVINGS; // may go below 0: more came out of the goal than went in
  const row = spending
    ? db.get<{ id: number; amount: number }>(`SELECT id, amount FROM month_expenses WHERE month_id = ? AND category = ? AND bucket = ?`, monthId, name, bucket)
    : db.get<{ id: number; amount: number }>(`SELECT id, amount FROM month_incomes WHERE month_id = ? AND source = ?`, monthId, name);
  if (!row) {
    if (change === 0 || (change < 0 && !savings)) return 0;
    if (spending) db.run(`INSERT INTO month_expenses (month_id, category, bucket, amount) VALUES (?, ?, ?, ?)`, monthId, name, bucket, change);
    else db.run(`INSERT INTO month_incomes (month_id, source, amount) VALUES (?, ?, ?)`, monthId, name, change);
    return change;
  }
  const next = round2(savings ? row.amount + change : Math.max(0, row.amount + change));
  if (Math.abs(next) < 0.005) db.run(`DELETE FROM ${table} WHERE id = ?`, row.id);
  else db.run(`UPDATE ${table} SET amount = ? WHERE id = ?`, next, row.id);
  return round2(next - row.amount);
}

/** Moves an account's balance in the entry's month and every later one. */
function shiftAccount(db: Db, m: { id: number; start_date: string }, account: string, amount: number, currency: string, mustExist: boolean, rates: Rates) {
  const rows = db.all<{ id: number; month_id: number; currency: string }>(
    `SELECT a.id, a.month_id, a.currency FROM month_accounts a JOIN months m ON m.id = a.month_id WHERE m.start_date >= ? AND a.account = ?`,
    m.start_date, account,
  );
  if (mustExist && !rows.some((r) => r.month_id === m.id)) throw new UserError(`There is no account called ${account} in that month. Choose another one.`);
  for (const r of rows) {
    const v = convert(amount, currency, r.currency, rates);
    if (v === null) throw new UserError(`There is no exchange rate for ${account} yet. Refresh the rates in Settings while online.`);
    db.run(`UPDATE month_accounts SET amount = ROUND(amount + ?, 2) WHERE id = ?`, round2(v), r.id);
  }
}

/** Everyone with an open loan, largest first. */
export const listLoans = (db: Db) =>
  db.all<Loan>(
    `SELECT kind, name AS person, ROUND(SUM(amount), 2) AS amount, MIN(date) AS since FROM entries WHERE linked = 1 AND kind IN ('lent', 'borrowed')
     GROUP BY kind, LOWER(name) HAVING SUM(amount) >= 0.005 ORDER BY amount DESC`,
  );

/** Nobody can give back more than they got. Call inside the transaction that changed `e`. */
function checkLoan(db: Db, e: EntryInput) {
  if (e.kind !== "lent" && e.kind !== "borrowed") return;
  const { v } = db.get<{ v: number }>(`SELECT COALESCE(SUM(amount), 0) AS v FROM entries WHERE linked = 1 AND kind = ? AND LOWER(name) = LOWER(?)`, e.kind, e.name)!;
  if (v < -0.004) throw new UserError(e.kind === "lent" ? `${e.name} would have given back more than you lent.` : `You would have paid ${e.name} back more than you borrowed.`);
}

/** What was given back settles the oldest loan of that person first. */
const STILL_OPEN = `CASE WHEN linked = 1 AND kind IN ('lent', 'borrowed') AND amount > 0 THEN MAX(0, MIN(amount, (
  SELECT ROUND(SUM(CASE WHEN o.amount < 0 OR (o.date, o.id) <= (entries.date, entries.id) THEN o.amount ELSE 0 END), 2)
  FROM entries o WHERE o.linked = 1 AND o.kind = entries.kind AND LOWER(o.name) = LOWER(entries.name)))) ELSE 0 END AS still_open`;
const COLUMNS = `id, kind, category, name, amount, date, time, account, to_account, bucket, note, linked, goal, ${STILL_OPEN}`;
type Row = Omit<Entry, "linked"> & { linked: number };
const toEntry = (r: Row): Entry => ({ ...r, linked: !!r.linked });

/** Counts an entry in its month and stores it. Call inside a transaction. */
export function insertEntry(db: Db, input: EntryInput, rates: Rates): number {
  const e = checkEntry(input);
  applyEntry(db, e, 1, rates);
  settle(db, e);
  if (e.category) db.run(`INSERT OR IGNORE INTO categories (name, bucket) VALUES (?, ?)`, e.category, e.bucket);
  const { id } = db.run(
    `INSERT INTO entries (kind, category, name, amount, date, account, to_account, bucket, note, goal, time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    e.kind, e.category, e.name, e.amount, e.date, e.account, e.to_account, e.bucket, e.note, e.goal ?? "", e.time ?? "",
  );
  checkLoan(db, e);
  return id;
}

/** Saves one or more entries, all or none (a split receipt is several). */
export const addEntries = (db: Db, list: EntryInput[], rates: Rates) => db.tx(() => list.map((e) => insertEntry(db, e, rates)));

export function getEntry(db: Db, id: number): Entry | null {
  const r = db.get<Row>(`SELECT ${COLUMNS} FROM entries WHERE id = ?`, id);
  return r && toEntry(r);
}

/** Takes the old version out of its month and puts the new one in. */
export function updateEntry(db: Db, id: number, input: EntryInput, rates: Rates) {
  const e = checkEntry(input);
  db.tx(() => {
    const old = getEntry(db, id);
    if (!old) throw new UserError("That entry no longer exists.");
    if (old.linked && sameMoney(old, e)) {
      // The month was changed here, so a later Cashew export must leave it alone.
      db.run(`UPDATE months SET source = '' WHERE ? BETWEEN start_date AND end_date`, e.date);
    } else if (old.linked) {
      applyEntry(db, old, -1, rates);
      applyEntry(db, e, 1, rates);
      settle(db, old, e);
    }
    if (e.category) db.run(`INSERT OR IGNORE INTO categories (name, bucket) VALUES (?, ?)`, e.category, e.bucket);
    db.run(
      `UPDATE entries SET kind = ?, category = ?, name = ?, amount = ?, date = ?, account = ?, to_account = ?, bucket = ?, note = ?, goal = ?, time = COALESCE(NULLIF(?, ''), time) WHERE id = ?`,
      e.kind, e.category, e.name, e.amount, e.date, e.account, e.to_account, e.bucket, e.note, e.goal ?? "", e.time ?? "", id,
    );
    checkLoan(db, old);
    checkLoan(db, e);
  });
}

export function deleteEntry(db: Db, id: number, rates: Rates) {
  db.tx(() => {
    const old = getEntry(db, id);
    if (!old) return;
    if (old.linked) {
      applyEntry(db, old, -1, rates);
      settle(db, old);
    }
    db.run(`DELETE FROM entries WHERE id = ?`, id);
    checkLoan(db, old);
  });
}

const MAX_TITLES = 500;
/** Titles used before, most used first, each with what it was filed under the last time. Port of `GetTitlesHandler`. */
export const listTitles = (db: Db) =>
  db.all<UsedTitle>(
    `SELECT title, kind, category, bucket FROM (
       SELECT name AS title, kind, category, bucket, date, COUNT(*) OVER same AS uses, ROW_NUMBER() OVER (same ORDER BY date DESC, id DESC) AS nth
       FROM entries WHERE kind <> 'transfer' AND (category <> '' OR kind IN ('lent', 'borrowed')) WINDOW same AS (PARTITION BY kind, bucket = ?, LOWER(name))
     ) WHERE nth = 1 ORDER BY uses DESC, date DESC, title LIMIT ?`,
    SAVINGS, MAX_TITLES,
  );

/** Everything that went into or came out of a goal, newest first. */
export const goalEntries = (db: Db, goal: string, limit: number) =>
  db.all<Row>(`SELECT ${COLUMNS} FROM entries WHERE goal = ? OR (category = ? AND bucket = ?) ORDER BY date DESC, time DESC, id DESC LIMIT ?`, goal, goal, SAVINGS, limit).map(toEntry);

export interface EntryFilter {
  search?: string;
  /** An entry kind, "loan" for lent and borrowed, or "saving": stored as an expense, but shown as money moved. */
  kind?: string;
  category?: string;
  limit: number;
}
export interface EntryList {
  items: Entry[];
  total: number;
  spent: number;
  saved: number;
  income: number;
}

export function listEntries(db: Db, f: EntryFilter): EntryList {
  const term = `%${(f.search ?? "").trim().replace(/[\\%_]/g, "\\$&")}%`;
  const where = `WHERE (name LIKE ? ESCAPE '\\' OR note LIKE ? ESCAPE '\\' OR category LIKE ? ESCAPE '\\' OR account LIKE ? ESCAPE '\\' OR to_account LIKE ? ESCAPE '\\' OR goal LIKE ? ESCAPE '\\')
    AND (? = '' OR CASE WHEN kind = 'expense' AND bucket = '${SAVINGS}' THEN 'saving' WHEN kind IN ('lent', 'borrowed') THEN 'loan' ELSE kind END = ?) AND (? = '' OR category = ?)`;
  const [kind, category] = [f.kind ?? "", f.category ?? ""];
  const args = [term, term, term, term, term, term, kind, kind, category, category];
  const sums = db.get<Omit<EntryList, "items">>(
    `SELECT COUNT(*) AS total,
       COALESCE(SUM(CASE WHEN kind = 'expense' AND bucket <> '${SAVINGS}' THEN amount END), 0) AS spent,
       COALESCE(SUM(CASE WHEN kind = 'expense' AND bucket = '${SAVINGS}' THEN amount END), 0) AS saved,
       COALESCE(SUM(CASE WHEN kind = 'income' THEN amount END), 0) AS income FROM entries ${where}`,
    ...args,
  )!;
  const items = db.all<Row>(`SELECT ${COLUMNS} FROM entries ${where} ORDER BY date DESC, time DESC, id DESC LIMIT ?`, ...args, f.limit).map(toEntry);
  return { items, ...sums };
}

