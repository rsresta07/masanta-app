/**
 * The accounts: which are savings (port of `cmd/accounts.go`), and adding, correcting and removing them.
 *
 * A balance typed here is a correction, not money that moved: it was already there when the month began.
 * So the month's start moves with it, and nothing counts as earned, spent or saved. Money that moves
 * between accounts is a transfer entry.
 */
import { localISO } from "../core/bs";
import { clean, round2 } from "../core/num";
import { normaliseCurrency, toNPR } from "../lib/currency";
import { renameInGraph } from "../lib/graph";
import { renameInCaptured } from "./captured";
import { UserError, type Db } from "./db";
import { removeQr } from "./qrs";
import { getRates } from "./rates";
import { getSetting, setSetting } from "./schema";

export const accountPrefs = (db: Db) =>
  db.all<{ account: string; savings: number; hidden: number }>(`SELECT account, savings, hidden FROM account_prefs ORDER BY account`).map((p) => ({ account: p.account, savings: !!p.savings, hidden: !!p.hidden }));

/**
 * Remembers whether an account is savings or money to spend. Moves no money: only what the months show as
 * started with, saved and left changes. `keep` leaves an earlier choice alone.
 */
export const setAccountSavings = (db: Db, account: string, savings: boolean, keep = false) =>
  db.run(`INSERT INTO account_prefs (account, savings) VALUES (?, ?) ON CONFLICT (account) ${keep ? "DO NOTHING" : "DO UPDATE SET savings = excluded.savings"}`, account, savings ? 1 : 0);

/** Leaves an account out of the row on Home, or brings it back. Nothing else changes: it still counts. */
export const setAccountHidden = (db: Db, account: string, hidden: boolean) =>
  db.run(`INSERT INTO account_prefs (account, hidden) VALUES (?, ?) ON CONFLICT (account) DO UPDATE SET hidden = excluded.hidden`, account, hidden ? 1 : 0);

export interface AccountInput {
  account: string;
  amount: number;
  currency: string;
  savings: boolean;
  /** Whether "started with" moves by the difference. Always so for savings, where it cancels out. */
  inStart: boolean;
}

interface Held {
  id: number;
  month_id: number;
  amount: number;
  currency: string;
  start_amount: number | null;
}

function inNPR(db: Db, amount: number, currency: string): number {
  const v = toNPR(amount, currency, getRates(db));
  if (v === null) throw new UserError(`There is no exchange rate for ${currency} yet. Refresh the rates in Settings while online.`);
  return v;
}

/** This month and any later one: earlier months stay as they were. */
const openMonths = (db: Db, now: Date) => db.all<{ id: number; start_date: string }>(`SELECT id, start_date FROM months WHERE end_date >= ? ORDER BY start_date`, localISO(now));

/** The balance a month began with: what was corrected before, else what the month before ended with, else today's. */
const startOf = (db: Db, h: Held, account: string, monthStart: string) =>
  h.start_amount ?? db.get<{ amount: number }>(
    `SELECT a.amount FROM month_accounts a WHERE a.account = ? AND a.month_id = (SELECT id FROM months WHERE start_date < ? ORDER BY start_date DESC LIMIT 1)`,
    account, monthStart,
  )?.amount ?? h.amount;

const moveStart = (db: Db, monthId: number, npr: number) =>
  db.run(`UPDATE months SET source = '', starting_balance = ROUND(starting_balance + ?, 2) WHERE id = ?`, round2(npr), monthId);

function checkName(db: Db, raw: string, old = ""): string {
  const name = clean(raw);
  if (!name) throw new UserError("Give the account a name.");
  if (name.toLowerCase() !== old.toLowerCase() && db.get(`SELECT 1 FROM month_accounts WHERE account = ?`, name)) {
    throw new UserError(`There is or was already an account called ${name}. Choose another name.`);
  }
  return name;
}
const checkAmount = (n: number) => {
  if (!Number.isFinite(n)) throw new UserError("Enter how much is in it. 0 is fine.");
  return round2(n);
};

export function addAccount(db: Db, a: AccountInput & { hidden?: boolean }, now: Date) {
  const amount = checkAmount(a.amount);
  const currency = normaliseCurrency(a.currency);
  const npr = inNPR(db, amount, currency);
  db.tx(() => {
    const open = openMonths(db, now);
    const name = clean(a.account);
    // A name that only earlier months know is an account that was removed: it comes back.
    const taken = db.get(`SELECT 1 FROM month_accounts WHERE account = ? AND month_id IN (SELECT id FROM months WHERE end_date >= ?)`, name, localISO(now));
    if (!name || taken) checkName(db, name);
    for (const m of open) {
      db.run(`INSERT INTO month_accounts (month_id, account, amount, currency, start_amount) VALUES (?, ?, ?, ?, ?)`, m.id, name, amount, currency, amount);
      moveStart(db, m.id, a.savings || a.inStart ? npr : 0);
    }
    setAccountSavings(db, name, a.savings);
    setAccountHidden(db, name, !!a.hidden);
  });
}

/** Renames an account everywhere and corrects its balance from this month on. The currency stays. */
export function updateAccount(db: Db, old: string, a: Omit<AccountInput, "currency">, now: Date) {
  const amount = checkAmount(a.amount);
  db.tx(() => {
    const name = checkName(db, a.account, old);
    const open = openMonths(db, now);
    const current = open[0] && held(db, open[0].id, old);
    if (!current) throw new UserError("That account no longer exists.");
    const diff = round2(amount - current.amount);
    if (diff) {
      const npr = inNPR(db, diff, current.currency);
      // Worked out for all months first: correcting one changes what the next one starts from.
      const rows = open.flatMap((m) => {
        const h = held(db, m.id, old);
        return h ? [{ h, start: startOf(db, h, old, m.start_date) }] : [];
      });
      for (const { h, start } of rows) {
        db.run(`UPDATE month_accounts SET amount = ?, start_amount = ? WHERE id = ?`, round2(h.amount + diff), round2(start + diff), h.id);
        moveStart(db, h.month_id, a.savings || a.inStart ? npr : 0);
      }
    }
    if (name !== old) {
      const hidden = accountPrefs(db).some((p) => p.hidden && p.account.toLowerCase() === old.toLowerCase());
      db.run(`UPDATE months SET source = '' WHERE id IN (SELECT month_id FROM month_accounts WHERE account = ?)`, old);
      db.run(`UPDATE month_accounts SET account = ? WHERE account = ?`, name, old);
      db.run(`UPDATE entries SET account = ? WHERE account = ? COLLATE NOCASE`, name, old);
      db.run(`UPDATE entries SET to_account = ? WHERE to_account = ? COLLATE NOCASE`, name, old);
      db.run(`UPDATE goal_places SET account = ? WHERE account = ?`, name, old);
      db.run(`UPDATE recurring SET account = ? WHERE account = ? COLLATE NOCASE`, name, old);
      db.run(`UPDATE OR REPLACE account_qrs SET account = ? WHERE account = ?`, name, old);
      renameInCaptured(db, old, name);
      setSetting(db, "graph", renameInGraph(getSetting(db, "graph"), old, name));
      if (getSetting(db, "last-account").toLowerCase() === old.toLowerCase()) setSetting(db, "last-account", name);
      db.run(`DELETE FROM account_prefs WHERE account = ?`, old);
      setAccountHidden(db, name, hidden);
    }
    setAccountSavings(db, name, a.savings);
  });
}

const held = (db: Db, monthId: number, account: string) =>
  db.get<Held>(`SELECT id, month_id, amount, currency, start_amount FROM month_accounts WHERE month_id = ? AND account = ?`, monthId, account);

/** Takes an account and the money in it out of this month on. Entries and earlier months keep it. */
export function removeAccount(db: Db, account: string, now: Date) {
  db.tx(() => {
    for (const m of openMonths(db, now)) {
      const h = held(db, m.id, account);
      if (!h) continue;
      moveStart(db, m.id, -(toNPR(h.amount, h.currency, getRates(db)) ?? 0));
      db.run(`DELETE FROM month_accounts WHERE id = ?`, h.id);
    }
    removeQr(db, account); // nobody should pay into it any more
  });
}
