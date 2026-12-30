/**
 * The JSON backup. Same format as the web app's export, so a file made there opens here and the other way
 * round. Port of `cmd/export.go` and `cmd/restore.go`.
 */
import { calendar, isDate, localDay, localISO, parseLabel, toDay, type Calendar } from "../core/bs";
import { clean, round2 } from "../core/num";
import type { AccountBalance, BudgetMonth, CategoryExpense, Debt, EntryKind, Frequency, IncomeItem, RepeatUnit } from "../core/types";
import { normaliseCurrency } from "../lib/currency";
import { qrSize } from "../lib/qr";
import { accountPrefs, setAccountHidden, setAccountSavings } from "./accounts";
import { cashewMemory, restoreCashewMemory, type CashewMemory } from "./cashewMemory";
import { UserError, type Db } from "./db";
import { isTime } from "./entries";
import { loadMonths, validBucket } from "./months";
import { listQrs, saveQr, setQrInWidget, type AccountQr } from "./qrs";
import { checkRule, loadRules } from "./recurring";
import { clearAll, getSetting, saveCalendar } from "./schema";

type MonthDoc = Pick<BudgetMonth, "name" | "start_date" | "end_date" | "starting_balance" | "total_net_income" | "budget" | "goal_fundamentals_pct" | "goal_fun_pct" | "goal_future_pct" | "incomes" | "expenses" | "accounts"> & {
  /** 'cashew' while Cashew keeps it up to date. Only written by this app, like `external_id`; the web app ignores both. */
  source?: string;
  /** Already taken off the starting balance, for the web app, which does not know loans. */
  lent?: number;
};
interface EntryDoc {
  /** Which Cashew entry it is, so a later import knows it. */
  external_id?: string;
  goal?: string;
  /** HH:MM, when known. */
  time?: string;
  id: string; kind: EntryKind; amount: number; description: string; date: string; category_name: string; account: string; to_account: string; note: string; bucket: string; linked: boolean;
}
export interface BackupDoc {
  exported_at: string;
  /** The calendar its months follow. Left out for Nepali months. */
  calendar?: Calendar;
  months: MonthDoc[];
  transactions: EntryDoc[];
  categories: { name: string; icon: string; color: string; bucket: string }[];
  savings: { name: string; type: string; target_amount: number; collected_total: number; remarks: string; target_date?: string }[];
  recurring: { kind: "expense" | "income"; name: string; bucket: string; amount: number; frequency: Frequency; due_day: number; due_month: number; every?: number; unit?: RepeatUnit | ""; starts_on?: string; category?: string; account?: string; note?: string; last_day?: string }[];
  /** `created_on` is when the limit began: unspent money carries over from that month on. */
  allowances: { category: string; amount: number; rollover: boolean; created_on?: string }[];
  tags: { tag: string; amount: number; category: string; note: string; date: string }[];
  /** `history` is what was owed in earlier months, which net worth is drawn from. */
  debts: (Omit<Debt, "id"> & { history?: { month_start: string; balance: number }[] })[];
  planned: { name: string; category: string; bucket: string; amount: number; month_start: string; paid_by?: string }[];
  /** Which accounts are savings; missing in older backups. */
  account_prefs?: { account: string; savings: boolean; hidden?: boolean }[];
  /** The QR codes to be paid with. Only for this app; the web app ignores them. */
  account_qrs?: AccountQr[];
  goal_places?: { goal: string; account: string; amount: number }[];
  /** Lent and borrowed entries. Kept apart from `transactions`, whose kinds the web app checks. */
  loans?: EntryDoc[];
  /** Only written by this app; the web app rebuilds without it. */
  goal_moves?: { name: string; month_start: string; delta: number; kind: string }[];
  /** What was chosen at the Cashew import, so the next one needs no answers again. Only for this app. */
  cashew?: CashewMemory | null;
}

export function exportBackup(db: Db, now: Date): BackupDoc {
  const fromCashew = new Set(db.all<{ id: number }>(`SELECT id FROM months WHERE source = 'cashew'`).map((m) => m.id));
  const entries = db
    .all<Omit<EntryDoc, "id" | "linked" | "external_id"> & { id: number; linked: number; external_id: string | null }>(`SELECT id, kind, amount, name AS description, date, time, category AS category_name, account, to_account, note, bucket, linked, external_id, goal FROM entries ORDER BY date, id`)
    .map(({ external_id, goal, time, ...e }) => ({ ...e, ...(time ? { time } : {}), ...(goal ? { goal } : {}), id: String(e.id), linked: !!e.linked, ...(external_id ? { external_id } : {}) }));
  const isLoan = (e: { kind: string }) => e.kind === "lent" || e.kind === "borrowed";
  return {
    exported_at: now.toISOString(),
    ...(calendar() === "english" ? { calendar: "english" as const } : {}),
    months: loadMonths(db, now).reverse().map(({ id, days: _d, days_left: _l, is_current: _c, closing_balance: _b, set_aside: _s, set_aside_start: _t, ...m }) => ({
      ...m,
      ...(m.lent ? { starting_balance: round2(m.starting_balance - m.lent) } : {}),
      ...(fromCashew.has(id) ? { source: "cashew" } : {}),
      incomes: m.incomes.map(({ source, amount }) => ({ source, amount })),
      expenses: m.expenses.map(({ category, bucket, amount }) => ({ category, bucket, amount })),
      accounts: m.accounts.map(({ account, amount, currency, start_amount }) => ({ account, amount, currency, ...(typeof start_amount === "number" ? { start_amount } : {}) })),
    })),
    transactions: entries.filter((e) => !isLoan(e)),
    loans: entries.filter(isLoan),
    categories: db.all(`SELECT name, icon, color, bucket FROM categories ORDER BY name`),
    savings: db.all(`SELECT name, type, target_amount, collected_total, remarks, target_date FROM goals ORDER BY name`),
    recurring: loadRules(db).map(({ id: _id, every, unit, starts_on, ...r }) => (r.frequency === "custom" ? { ...r, every, unit, starts_on } : r)),
    allowances: db.all<{ category: string; amount: number; rollover: number; created_on: string }>(`SELECT category, amount, rollover, created_on FROM allowances ORDER BY category`).map((a) => ({ ...a, rollover: !!a.rollover })),
    tags: db.all(`SELECT tag, amount, category, note, date FROM tags ORDER BY date, id`),
    debts: db.all<Debt>(`SELECT id, name, balance, apr, min_payment FROM debts ORDER BY name`).map(({ id, ...d }) => ({
      ...d, history: db.all<{ month_start: string; balance: number }>(`SELECT month_start, balance FROM debt_balances WHERE debt_id = ? ORDER BY month_start`, id),
    })),
    planned: db.all<{ name: string; category: string; bucket: string; amount: number; month_start: string; entry_id: number | null }>(`SELECT name, category, bucket, amount, month_start, entry_id FROM planned ORDER BY month_start, id`)
      .map(({ entry_id, ...p }) => (entry_id === null ? p : { ...p, paid_by: String(entry_id) })),
    account_prefs: accountPrefs(db),
    account_qrs: listQrs(db),
    goal_places: db.all(`SELECT goal, account, amount FROM goal_places ORDER BY goal, account`),
    goal_moves: db.all(`SELECT name, month_start, delta, kind FROM goal_moves ORDER BY month_start, id`),
    cashew: cashewMemory(db),
  };
}

const REMIND_AFTER = 30; // days
const WORTH_KEEPING = 20; // entries

/** Whether to remind the person to save a backup. Not while Cashew has the same data anyway. */
export function backupDue(db: Db, now: Date): boolean {
  const day = backupDay(db, now);
  return day !== null && day <= localDay(now);
}

/** Whether Home warns about it: only on the first day it sees that a backup is due, then a month later again. */
export function backupWarning(db: Db, now: Date): boolean {
  const shown = getSetting(db, "backup-shown");
  const days = shown ? localDay(now) - toDay(shown) : 0;
  return backupDue(db, now) && (days <= 0 || days >= REMIND_AFTER);
}

/** The day the next backup is due, which may be past. Null when there is nothing to remind about. */
export function backupDay(db: Db, now: Date): number | null {
  if (getSetting(db, "cashew-auto") === "1" || db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM entries`)!.n < WORTH_KEEPING) return null;
  const last = [getSetting(db, "last-backup"), getSetting(db, "backup-later")].sort()[1];
  return last ? toDay(last) + REMIND_AFTER : localDay(now);
}

/** Reads a backup file's text, or says it is not one. */
export function parseBackup(text: string): BackupDoc {
  let doc: Partial<BackupDoc> | null = null;
  try {
    doc = JSON.parse(text) as Partial<BackupDoc>;
  } catch {
    // handled below
  }
  if (!doc || typeof doc !== "object" || (!Array.isArray(doc.months) && !Array.isArray(doc.transactions))) throw new UserError("This is not a backup from Masanta.");
  const list = <T>(v: T[] | null | undefined): T[] => (Array.isArray(v) ? v : []);
  // The field may be lost on the way, for example through the web app; the names still tell.
  const english = doc.calendar === "english" || list(doc.months).some((m) => parseLabel(String(m?.name ?? ""), "english") !== null);
  return {
    exported_at: String(doc.exported_at ?? ""), ...(english ? { calendar: "english" as const } : {}), months: list(doc.months), transactions: list(doc.transactions), categories: list(doc.categories), savings: list(doc.savings),
    recurring: list(doc.recurring), allowances: list(doc.allowances), tags: list(doc.tags), debts: list(doc.debts), planned: list(doc.planned), loans: list(doc.loans), goal_places: list(doc.goal_places), goal_moves: list(doc.goal_moves), account_prefs: list(doc.account_prefs), account_qrs: list(doc.account_qrs), cashew: doc.cashew ?? null,
  };
}

const num = (v: unknown) => (Number.isFinite(Number(v)) ? round2(Number(v)) : 0);

/** Replaces everything on the phone with the backup, and follows its calendar. All or nothing. */
export function restoreBackup(db: Db, doc: BackupDoc, now: Date) {
  let skipped = 0;
  let months = 0;
  let entries = 0;
  db.tx(() => {
    clearAll(db, false);
    saveCalendar(db, doc.calendar ?? "nepali");
    for (const m of doc.months) {
      if (!clean(m.name) || !isDate(m.start_date) || !isDate(m.end_date)) {
        skipped++;
        continue;
      }
      const pct = [m.goal_fundamentals_pct, m.goal_fun_pct, m.goal_future_pct].map(num);
      const [a, b, c] = pct[0] + pct[1] + pct[2] > 0 ? pct : [40, 40, 20];
      const { id, changes } = db.run(
        `INSERT OR IGNORE INTO months (name, start_date, end_date, starting_balance, total_net_income, budget, goal_fundamentals_pct, goal_fun_pct, goal_future_pct, source, lent) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        clean(m.name), m.start_date, m.end_date, round2(num(m.starting_balance) + num(m.lent)), num(m.total_net_income), num(m.budget), a, b, c, m.source === "cashew" ? "cashew" : "", num(m.lent),
      );
      if (!changes) continue;
      months++;
      for (const i of (m.incomes ?? []) as IncomeItem[]) if (clean(i.source)) db.run(`INSERT OR IGNORE INTO month_incomes (month_id, source, amount) VALUES (?, ?, ?)`, id, clean(i.source), num(i.amount));
      for (const e of (m.expenses ?? []) as CategoryExpense[]) {
        if (clean(e.category) && validBucket(e.bucket)) db.run(`INSERT OR IGNORE INTO month_expenses (month_id, category, bucket, amount) VALUES (?, ?, ?, ?)`, id, clean(e.category), e.bucket, num(e.amount));
      }
      for (const x of (m.accounts ?? []) as AccountBalance[]) if (clean(x.account)) db.run(`INSERT OR IGNORE INTO month_accounts (month_id, account, amount, currency, start_amount) VALUES (?, ?, ?, ?, ?)`, id, clean(x.account), num(x.amount), normaliseCurrency(x.currency), typeof x.start_amount === "number" ? num(x.start_amount) : null);
    }
    for (const c of doc.categories) if (clean(c.name)) db.run(`INSERT OR IGNORE INTO categories (name, icon, color, bucket) VALUES (?, ?, ?, ?)`, clean(c.name), c.icon ?? "", c.color ?? "", validBucket(c.bucket) ? c.bucket : "");
    for (const g of doc.savings) if (clean(g.name)) db.run(`INSERT OR IGNORE INTO goals (name, type, target_amount, collected_total, remarks, target_date) VALUES (?, ?, ?, ?, ?, ?)`, clean(g.name), g.type || "Need", num(g.target_amount), num(g.collected_total), g.remarks ?? "", isDate(g.target_date ?? "") ? g.target_date! : "");
    for (const p of doc.account_prefs ?? []) {
      if (!clean(p.account)) continue;
      setAccountSavings(db, clean(p.account), !!p.savings, true);
      if (p.hidden) setAccountHidden(db, clean(p.account), true);
    }
    for (const q of doc.account_qrs ?? []) {
      if (!clean(q.account) || !qrSize(String(q.dots))) continue;
      saveQr(db, clean(q.account), q.dots);
      setQrInWidget(db, clean(q.account), !!q.widget);
    }
    for (const p of doc.goal_places ?? []) if (clean(p.goal) && clean(p.account)) db.run(`INSERT OR IGNORE INTO goal_places (goal, account, amount) VALUES (?, ?, ?)`, clean(p.goal), clean(p.account), num(p.amount));
    for (const g of doc.goal_moves ?? []) if (clean(g.name) && isDate(g.month_start)) db.run(`INSERT INTO goal_moves (name, month_start, delta, kind) VALUES (?, ?, ?, ?)`, clean(g.name), g.month_start, num(g.delta), g.kind ?? "");
    for (const r of doc.recurring) {
      try {
        const it = checkRule({ kind: r.kind, name: r.name, bucket: r.bucket, amount: r.amount, frequency: r.frequency || "monthly", due_day: r.due_day, due_month: r.due_month, every: r.every, unit: r.unit, starts_on: r.starts_on });
        db.run(`INSERT OR IGNORE INTO recurring (kind, name, bucket, amount, frequency, due_day, due_month, every, unit, starts_on, category, account, note, last_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          it.kind, it.name, it.bucket, it.amount, it.frequency, it.due_day, it.due_month, it.every, it.unit, it.starts_on, clean(r.category), clean(r.account), r.note ?? "", isDate(r.last_day ?? "") ? r.last_day! : "");
      } catch (e) {
        if (!(e instanceof UserError)) throw e;
        skipped++;
      }
    }
    for (const a of doc.allowances) if (clean(a.category)) db.run(`INSERT OR IGNORE INTO allowances (category, amount, rollover, created_on) VALUES (?, ?, ?, ?)`, clean(a.category), num(a.amount), a.rollover ? 1 : 0, isDate(a.created_on ?? "") ? a.created_on! : localISO(now));
    for (const t of doc.tags) if (t.tag && isDate(t.date)) db.run(`INSERT INTO tags (tag, amount, category, note, date) VALUES (?, ?, ?, ?, ?)`, t.tag, num(t.amount), t.category ?? "", t.note ?? "", t.date);
    for (const d of doc.debts) {
      if (!clean(d.name)) continue;
      const { id, changes } = db.run(`INSERT OR IGNORE INTO debts (name, balance, apr, min_payment) VALUES (?, ?, ?, ?)`, clean(d.name), num(d.balance), num(d.apr), num(d.min_payment));
      if (!changes) continue;
      const history = (Array.isArray(d.history) ? d.history : []).filter((b) => isDate(b.month_start));
      for (const b of history) db.run(`INSERT OR IGNORE INTO debt_balances (debt_id, month_start, balance) VALUES (?, ?, ?)`, id, b.month_start, num(b.balance));
      // Older backups know only what is owed now.
      if (!history.length) db.run(`INSERT INTO debt_balances (debt_id, month_start, balance) SELECT ?, COALESCE(MAX(start_date), ?), ? FROM months`, id, localISO(now), num(d.balance));
    }
    if (doc.cashew) restoreCashewMemory(db, doc.cashew);
    const newId = new Map<string, number>();
    const seen = new Set<string>();
    for (const e of [...doc.transactions, ...(doc.loans ?? [])]) {
      const kind = e.kind || "expense";
      if (!clean(e.description) || !["expense", "income", "transfer", "lent", "borrowed"].includes(kind) || !num(e.amount) || !isDate(e.date)) {
        skipped++;
        continue;
      }
      const external = typeof e.external_id === "string" && e.external_id && !seen.has(e.external_id) ? e.external_id : null;
      if (external) seen.add(external);
      const { id } = db.run(
        `INSERT INTO entries (kind, category, name, amount, date, account, to_account, bucket, note, linked, external_id, goal, time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        kind, clean(e.category_name), clean(e.description), num(e.amount), e.date, clean(e.account), clean(e.to_account), e.bucket ?? "", e.note ?? "", e.linked ? 1 : 0, external, clean(e.goal), isTime(e.time) ? e.time : "",
      );
      newId.set(String(e.id), id);
      entries++;
    }
    for (const p of doc.planned) {
      const paid = p.paid_by ? newId.get(p.paid_by) : null;
      if (!clean(p.category) || !validBucket(p.bucket) || !isDate(p.month_start) || paid === undefined) {
        skipped++;
        continue;
      }
      db.run(`INSERT INTO planned (name, category, bucket, amount, month_start, entry_id) VALUES (?, ?, ?, ?, ?, ?)`, clean(p.name) || clean(p.category), clean(p.category), p.bucket, num(p.amount), p.month_start, paid);
    }
  });
  return { months, entries, skipped };
}
