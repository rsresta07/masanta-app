import { setCalendar, type Calendar } from "../core/bs";
import type { Db } from "./db";

/**
 * The tables, one step per version. The phone remembers the last step it ran (`PRAGMA user_version`) and
 * runs the newer ones at start. Never edit a step that shipped: add a new one at the end.
 */
const STEPS = [
  `
  CREATE TABLE months (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, start_date TEXT NOT NULL, end_date TEXT NOT NULL,
    starting_balance REAL NOT NULL DEFAULT 0, total_net_income REAL NOT NULL DEFAULT 0, budget REAL NOT NULL DEFAULT 0,
    goal_fundamentals_pct REAL NOT NULL DEFAULT 40, goal_fun_pct REAL NOT NULL DEFAULT 40, goal_future_pct REAL NOT NULL DEFAULT 20,
    source TEXT NOT NULL DEFAULT ''  -- 'cashew' while it is exactly as the last import wrote it
  );
  CREATE TABLE month_incomes (
    id INTEGER PRIMARY KEY, month_id INTEGER NOT NULL REFERENCES months(id) ON DELETE CASCADE,
    source TEXT NOT NULL COLLATE NOCASE, amount REAL NOT NULL, UNIQUE (month_id, source)
  );
  CREATE TABLE month_expenses (
    id INTEGER PRIMARY KEY, month_id INTEGER NOT NULL REFERENCES months(id) ON DELETE CASCADE,
    category TEXT NOT NULL COLLATE NOCASE, bucket TEXT NOT NULL, amount REAL NOT NULL, UNIQUE (month_id, category, bucket)
  );
  CREATE TABLE month_accounts (
    id INTEGER PRIMARY KEY, month_id INTEGER NOT NULL REFERENCES months(id) ON DELETE CASCADE,
    account TEXT NOT NULL COLLATE NOCASE, amount REAL NOT NULL DEFAULT 0, currency TEXT NOT NULL DEFAULT 'NPR', UNIQUE (month_id, account)
  );
  CREATE TABLE categories (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE, icon TEXT NOT NULL DEFAULT '', color TEXT NOT NULL DEFAULT '',
    bucket TEXT NOT NULL DEFAULT '', is_default INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE entries (
    id INTEGER PRIMARY KEY, kind TEXT NOT NULL, category TEXT NOT NULL DEFAULT '' COLLATE NOCASE, name TEXT NOT NULL,
    amount REAL NOT NULL, date TEXT NOT NULL, account TEXT NOT NULL DEFAULT '', to_account TEXT NOT NULL DEFAULT '',
    bucket TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', linked INTEGER NOT NULL DEFAULT 1, external_id TEXT UNIQUE
  );
  CREATE INDEX entries_by_date ON entries (date DESC, id DESC);
  CREATE TABLE goals (
    name TEXT PRIMARY KEY COLLATE NOCASE, target_amount REAL NOT NULL DEFAULT 0, collected_total REAL NOT NULL DEFAULT 0,
    type TEXT NOT NULL DEFAULT 'Need', remarks TEXT NOT NULL DEFAULT '', target_date TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE goal_moves (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE, month_start TEXT NOT NULL, delta REAL NOT NULL, kind TEXT NOT NULL
  );
  CREATE TABLE recurring (
    id INTEGER PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL COLLATE NOCASE, bucket TEXT NOT NULL DEFAULT '', amount REAL NOT NULL,
    frequency TEXT NOT NULL, due_day INTEGER NOT NULL, due_month INTEGER NOT NULL DEFAULT 0, UNIQUE (kind, name, bucket)
  );
  CREATE TABLE allowances (
    category TEXT PRIMARY KEY COLLATE NOCASE, amount REAL NOT NULL, rollover INTEGER NOT NULL DEFAULT 0, created_on TEXT NOT NULL
  );
  CREATE TABLE planned (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, bucket TEXT NOT NULL, amount REAL NOT NULL,
    month_start TEXT NOT NULL, entry_id INTEGER REFERENCES entries(id) ON DELETE SET NULL  -- deleting the entry brings the plan back
  );
  CREATE TABLE debts (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE, balance REAL NOT NULL, apr REAL NOT NULL DEFAULT 0, min_payment REAL NOT NULL DEFAULT 0
  );
  CREATE TABLE debt_balances (
    debt_id INTEGER NOT NULL REFERENCES debts(id) ON DELETE CASCADE, month_start TEXT NOT NULL, balance REAL NOT NULL, PRIMARY KEY (debt_id, month_start)
  );
  CREATE TABLE tags (
    id INTEGER PRIMARY KEY, tag TEXT NOT NULL, amount REAL NOT NULL, category TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', date TEXT NOT NULL
  );
  CREATE TABLE rates (currency TEXT PRIMARY KEY, npr REAL NOT NULL);
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `,
  `CREATE TABLE account_prefs (account TEXT PRIMARY KEY COLLATE NOCASE, savings INTEGER NOT NULL DEFAULT 0);`,
  // What an account held when the month began, when it is not simply what the month before ended with.
  `ALTER TABLE month_accounts ADD COLUMN start_amount REAL;`,
  // Money lent and borrowed: what left the month's cash without being spent (below 0: more came in).
  // Rules with a last_day are entries that repeat: added on each due day after it, not at the start of a month.
  `ALTER TABLE months ADD COLUMN lent REAL NOT NULL DEFAULT 0;
   ALTER TABLE recurring ADD COLUMN category TEXT NOT NULL DEFAULT '';
   ALTER TABLE recurring ADD COLUMN account TEXT NOT NULL DEFAULT '';
   ALTER TABLE recurring ADD COLUMN note TEXT NOT NULL DEFAULT '';
   ALTER TABLE recurring ADD COLUMN last_day TEXT NOT NULL DEFAULT '';`,
  // Which goal an entry was paid from, and which accounts hold a goal's money (NPR, on top of month_accounts).
  `ALTER TABLE entries ADD COLUMN goal TEXT NOT NULL DEFAULT '' COLLATE NOCASE;
   CREATE TABLE goal_places (
     goal TEXT NOT NULL COLLATE NOCASE, account TEXT NOT NULL COLLATE NOCASE, amount REAL NOT NULL, PRIMARY KEY (goal, account)
   );`,
  // Accounts the person left out of the row on Home. They still count and can be picked everywhere.
  `ALTER TABLE account_prefs ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;`,
  // Payments to check: read from notifications (kind 'payment'), or a bill or repeating entry that is due (kind 'due').
  // Not in the backup. The text is emptied as soon as the person has dealt with it.
  `CREATE TABLE captured (
     id INTEGER PRIMARY KEY, key TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, app TEXT NOT NULL DEFAULT '', sender TEXT NOT NULL DEFAULT '',
     text TEXT NOT NULL DEFAULT '', posted_at INTEGER NOT NULL, amount REAL, direction TEXT NOT NULL DEFAULT '', name TEXT NOT NULL DEFAULT '',
     category TEXT NOT NULL DEFAULT '', bucket TEXT NOT NULL DEFAULT '', account TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'waiting'
   );`,
  // The QR code people scan to pay into an account, as in lib/qr.ts. It is in the widget only when chosen.
  `CREATE TABLE account_qrs (account TEXT PRIMARY KEY COLLATE NOCASE, dots TEXT NOT NULL, widget INTEGER NOT NULL DEFAULT 0);`,
  // Only a new phone gets the questions of the first start: one that has months was in use already.
  `INSERT OR IGNORE INTO settings (key, value) SELECT 'welcome', 'done' WHERE EXISTS (SELECT 1 FROM months);`,
  // HH:MM on the entry's day, or empty when nobody said.
  `ALTER TABLE entries ADD COLUMN time TEXT NOT NULL DEFAULT '';`,
  // Every so many days, weeks, months or years from a day of its own, when frequency is 'custom'.
  `ALTER TABLE recurring ADD COLUMN every INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE recurring ADD COLUMN unit TEXT NOT NULL DEFAULT '';
   ALTER TABLE recurring ADD COLUMN starts_on TEXT NOT NULL DEFAULT '';`,
];

export const STARTER_CATEGORIES: [name: string, icon: string, color: string, bucket: string][] = [
  ["Groceries", "🥬", "#66bb6a", "Fundamentals"],
  ["Rent & Mortgage", "🏠", "#8d6e63", "Fundamentals"],
  ["Utilities", "🧾", "#4caf50", "Fundamentals"],
  ["Transportation", "🚌", "#ffb300", "Fundamentals"],
  ["Dining Out", "🍔", "#ff7043", "Fun Bucket"],
  ["Entertainment", "🍿", "#2196f3", "Fun Bucket"],
  ["Shopping", "🛍️", "#e91e63", "Fun Bucket"],
  ["Healthcare", "🩺", "#42a5f5", "Fundamentals"],
  ["Personal Care", "💅", "#9c27b0", "Fun Bucket"],
  ["Investment & Savings", "📈", "#3f51b5", "Future You"],
  ["Insurance & Taxes", "🧾", "#607d8b", "Fundamentals"],
  ["Education", "🎓", "#7e57c2", "Fundamentals"],
  ["Salary", "💰", "#26a69a", ""],
  ["Other income", "🪙", "#9575cd", ""],
];

function seed(db: Db) {
  for (const c of STARTER_CATEGORIES) db.run(`INSERT OR IGNORE INTO categories (name, icon, color, bucket, is_default) VALUES (?, ?, ?, ?, 1)`, ...c);
}

export function migrate(db: Db) {
  db.exec("PRAGMA foreign_keys = ON");
  const done = db.get<{ user_version: number }>("PRAGMA user_version")?.user_version ?? 0;
  STEPS.slice(done).forEach((step, i) =>
    db.tx(() => {
      db.exec(step);
      if (done + i === 0) seed(db);
      db.exec(`PRAGMA user_version = ${done + i + 1}`);
    }),
  );
}

const MONEY_TABLES = [
  "planned", "entries", "months", "categories", "goals", "goal_moves", "recurring", "allowances", "debts", "tags", "account_prefs", "goal_places", "account_qrs",
];

/** Empties everything about money; settings (theme, safety copy) stay. Call inside a transaction. */
export function clearAll(db: Db, reseed: boolean) {
  for (const t of MONEY_TABLES) db.run(`DELETE FROM ${t}`);
  if (reseed) seed(db);
}

export const getSetting = (db: Db, key: string) => db.get<{ value: string }>(`SELECT value FROM settings WHERE key = ?`, key)?.value ?? "";
export const setSetting = (db: Db, key: string, value: string) =>
  db.run(`INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`, key, value);
/** Whether spending comes from payment notifications. Here because the months and the bills both ask. */
export const isCaptureOn = (db: Db) => getSetting(db, "capture") === "1";

/** Makes the calendar follow the stored choice. Call at start, and after anything that may have been undone. */
export const loadCalendar = (db: Db) => setCalendar(getSetting(db, "calendar") === "english" ? "english" : "nepali");
/** Stores the choice only. To move the months along with it: `changeCalendar` in `data/calendar.ts`. */
export function saveCalendar(db: Db, cal: Calendar) {
  setSetting(db, "calendar", cal === "english" ? cal : "");
  setCalendar(cal);
}
