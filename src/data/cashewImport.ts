/** Saves a Cashew backup. Port of `cmd/cashew_import.go`. Repeating it with a newer file is safe. */
import { bsIndex, monthLabel, monthOfDay, monthRange, toISO, weekday } from "../core/bs";
import type { CashewResult, CashewRule, Row } from "../core/cashew";
import { round, round2, sum } from "../core/num";
import { SAVINGS } from "../core/predict";
import type { AccountBalance, RecurringItem } from "../core/types";
import { accountPrefs, setAccountSavings } from "./accounts";
import { exportBackup } from "./backup";
import type { Db } from "./db";
import { currentMonth, monthStart } from "./months";
import { checkRule } from "./recurring";
import { setSetting } from "./schema";

const HINTS: [bucket: string, words: string[]][] = [
  [SAVINGS, ["invest", "saving", "emergency", "retire", "mutual fund", "sip", "share market"]],
  ["Fundamentals", [
    "grocer", "rent", "mortgage", "utilit", "bill", "fee", "internet", "phone", "sim", "electric", "water", "gas", "fuel",
    "transport", "transit", "bike", "health", "medic", "hospital", "insur", "tax", "school", "college", "educat", "tuition",
    "lunch", "dining", "food", "tea", "baker", "loan", "charge", "work", "book", "family", "child",
  ]],
];
export function guessBucket(category: string): string {
  const low = category.toLowerCase();
  return HINTS.find(([, words]) => words.some((w) => low.includes(w)))?.[0] ?? "Fun Bucket";
}

/** The bucket used most for each category here before. */
function knownBuckets(db: Db): Map<string, string> {
  const rows = db.all<{ category: string; bucket: string }>(`SELECT LOWER(category) AS category, bucket FROM month_expenses GROUP BY LOWER(category), bucket ORDER BY COUNT(*), bucket`);
  return new Map(rows.map((r) => [r.category, r.bucket])); // the most used one comes last and stays
}

interface Existing {
  id: number;
  name: string;
  /** Something was entered in it. */
  filled: number;
  /** Exactly as the last import wrote it, so a newer backup may refresh it. */
  imported: number;
}
const existingMonths = (db: Db) =>
  new Map(
    db.all<Existing>(
      `SELECT id, name, (total_net_income > 0 OR EXISTS (SELECT 1 FROM month_expenses WHERE month_id = months.id AND amount > 0) OR EXISTS (SELECT 1 FROM entries WHERE kind IN ('lent', 'borrowed') AND external_id IS NULL AND date BETWEEN start_date AND end_date)) AS filled, source = 'cashew' AS imported FROM months`,
    ).map((m) => [m.name, m]),
  );
const total = (rows: Row[]) => round2(sum(rows.map((r) => r.amount)));

export interface CashewPreview {
  first: string;
  last: string;
  months: { name: string; income: number; spent: number; saved: number; in_app: boolean }[];
  categories: { name: string; bucket: string; icon: string; color: string; known: boolean; total: number }[];
  accounts: AccountBalance[];
}

/** What an import would do. Changes nothing. */
export function previewCashew(db: Db, res: CashewResult): CashewPreview {
  const have = existingMonths(db);
  const known = knownBuckets(db);
  const prefs = accountPrefs(db);
  const totals = new Map<string, number>();
  const months: CashewPreview["months"] = [];
  for (const m of res.months) {
    for (const e of m.expenses) totals.set(e.name, (totals.get(e.name) ?? 0) + e.amount);
    const old = have.get(monthLabel(m.month));
    const row = { name: monthLabel(m.month), income: total(m.incomes), spent: total(m.expenses), saved: total(m.deposits), in_app: !!old?.filled && !old.imported };
    if (row.income > 0 || row.spent > 0 || row.saved > 0) months.push(row);
  }
  const categories = [...totals].map(([name, t]) => {
    const look = res.looks.find((l) => l.name === name);
    const bucket = known.get(name.toLowerCase());
    return { name, total: round(t), bucket: bucket ?? guessBucket(name), known: !!bucket, icon: look?.icon ?? "", color: look?.color ?? "" };
  });
  return {
    first: toISO(res.first), last: toISO(res.last), months,
    // Guessed ones first: those are worth a look.
    categories: categories.sort((a, b) => Number(a.known) - Number(b.known) || b.total - a.total),
    accounts: (res.months[res.months.length - 1]?.accounts ?? []).map((a) => ({
      ...a, in_goals: round2(sum(res.goals.flatMap((g) => g.places).filter((p) => p.account === a.account).map((p) => p.amount))), savings: prefs.find((p) => p.account.toLowerCase() === a.account.toLowerCase())?.savings ?? res.savingsAccounts.includes(a.account),
    })),
  };
}

export interface CashewOptions {
  /** Months that have figures both here and in Cashew. */
  existing: "keep" | "replace";
  buckets: Record<string, string>;
  transactions: boolean;
  goals: boolean;
  recurring: boolean;
  limits: boolean;
  /** Accounts kept apart from money to spend. Left out: earlier choices stay, new accounts follow the suggestion. */
  savings_accounts?: string[];
  /** Names of months changed here that should follow Cashew again. */
  take_back?: string[];
}

export function importCashew(db: Db, res: CashewResult, opt: CashewOptions, now: Date) {
  const known = knownBuckets(db);
  const bucketOf = (c: string) => opt.buckets[c] ?? known.get(c.toLowerCase()) ?? guessBucket(c);
  const replace = opt.existing === "replace";
  const n = { months_added: 0, months_replaced: 0, months_kept: 0, transactions: 0, goals: 0, recurring: 0, limits: 0 };

  db.tx(() => {
    // Replacing overwrites typed figures, so a copy is kept that Settings can put back.
    if (replace || opt.take_back?.length) keepSafetyCopy(db, now);
    for (const name of opt.take_back ?? []) db.run(`UPDATE months SET source = 'cashew' WHERE name = ?`, name);
    const have = existingMonths(db);
    const pct = db.get<{ a: number; b: number; c: number }>(`SELECT goal_fundamentals_pct AS a, goal_fun_pct AS b, goal_future_pct AS c FROM months ORDER BY start_date DESC LIMIT 1`) ?? { a: 40, b: 40, c: 20 };
    const written = new Set<number>();
    for (const m of res.months) {
      const old = have.get(monthLabel(m.month));
      const blank = !m.incomes.length && !m.expenses.length && !m.deposits.length;
      if (old && ((blank && !old.imported) || (old.filled && !replace && !old.imported))) {
        if (old.filled && !blank) n.months_kept++;
        continue;
      }
      const income = total(m.incomes);
      let id = old?.id ?? 0;
      if (old) {
        // A budget set here stays when Cashew has none for that month.
        db.run(`UPDATE months SET starting_balance = ?, total_net_income = ?, lent = ?, source = 'cashew', budget = CASE WHEN ? > 0 THEN ? ELSE budget END WHERE id = ?`, m.start, income, m.lent, m.budget, m.budget, id);
        for (const t of ["month_incomes", "month_expenses", "month_accounts"]) db.run(`DELETE FROM ${t} WHERE month_id = ?`, id);
      } else {
        const [start, end] = monthRange(m.month).map(toISO);
        id = db.run(
          `INSERT INTO months (name, start_date, end_date, starting_balance, total_net_income, budget, goal_fundamentals_pct, goal_fun_pct, goal_future_pct, lent, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'cashew')`,
          monthLabel(m.month), start, end, m.start, income, m.budget, pct.a, pct.b, pct.c, m.lent,
        ).id;
      }
      written.add(m.month);
      if (old?.filled) n.months_replaced++;
      else if (!blank) n.months_added++;

      for (const r of m.incomes) db.run(`INSERT INTO month_incomes (month_id, source, amount) VALUES (?, ?, ?) ON CONFLICT (month_id, source) DO UPDATE SET amount = ROUND(amount + excluded.amount, 2)`, id, r.name, r.amount);
      const spend = [...m.expenses.map((r) => ({ ...r, bucket: bucketOf(r.name) })), ...m.deposits.map((r) => ({ ...r, bucket: SAVINGS }))];
      for (const r of spend) db.run(`INSERT INTO month_expenses (month_id, category, bucket, amount) VALUES (?, ?, ?, ?) ON CONFLICT (month_id, category, bucket) DO UPDATE SET amount = ROUND(amount + excluded.amount, 2)`, id, r.name, r.bucket, r.amount);
      for (const a of m.accounts) db.run(`INSERT OR IGNORE INTO month_accounts (month_id, account, amount, currency) VALUES (?, ?, ?, ?)`, id, a.account, a.amount, a.currency);
    }

    for (const a of res.months[res.months.length - 1]?.accounts ?? []) {
      setAccountSavings(db, a.account, (opt.savings_accounts ?? res.savingsAccounts).includes(a.account), !opt.savings_accounts);
    }
    // For a short time an import turned such an account into a goal without a target; it is an account again.
    for (const name of res.savingsAccounts) {
      const { changes } = db.run(`DELETE FROM goals WHERE name = ? AND target_amount = 0 AND remarks = 'Imported from Cashew'`, name);
      if (changes) db.run(`DELETE FROM goal_moves WHERE name = ?`, name);
    }

    if (opt.goals) {
      const current = currentMonth(now);
      const refresh = replace || (written.has(current) && !!have.get(monthLabel(current))?.imported);
      for (const g of res.goals) {
        const exists = db.get(`SELECT 1 FROM goals WHERE name = ?`, g.name);
        if (exists && !refresh) continue;
        db.run(
          `INSERT INTO goals (name, target_amount, collected_total, remarks, target_date) VALUES (?, ?, ?, 'Imported from Cashew', ?)
           ON CONFLICT (name) DO UPDATE SET target_amount = excluded.target_amount, collected_total = excluded.collected_total, target_date = excluded.target_date`,
          g.name, g.target, g.collected, g.end,
        );
        db.run(`DELETE FROM goal_moves WHERE name = ?`, g.name);
        db.run(`DELETE FROM goal_places WHERE goal = ?`, g.name);
        for (const p of g.places) db.run(`INSERT INTO goal_places (goal, account, amount) VALUES (?, ?, ?) ON CONFLICT (goal, account) DO UPDATE SET amount = ROUND(amount + excluded.amount, 2)`, g.name, p.account, p.amount);
        for (const [m, delta] of g.moves) if (round2(delta)) db.run(`INSERT INTO goal_moves (name, month_start, delta, kind) VALUES (?, ?, ?, 'deposit')`, g.name, monthStart(m), round2(delta));
        n.goals++;
      }
    }
    if (opt.recurring) {
      // Not added to this month: what was really paid is already in the import.
      for (const r of res.recurring) n.recurring += importRule(db, r, bucketOf, replace);
    }
    if (opt.limits) {
      for (const l of res.limits) n.limits += db.run(`INSERT OR IGNORE INTO allowances (category, amount, created_on) VALUES (?, ?, ?)`, l.name, l.amount, toISO(monthRange(currentMonth(now))[0])).changes;
    }
    if (opt.transactions) n.transactions = importEntries(db, res, written, replace, bucketOf);
  });
  return n;
}

function importRule(db: Db, r: CashewRule, bucketOf: (c: string) => string, replace: boolean): number {
  const m = monthOfDay(r.nextDay);
  const weekly = r.frequency === "weekly";
  const rule: Omit<RecurringItem, "id"> = {
    kind: r.income ? "income" : "expense", name: r.name, bucket: r.income ? "" : bucketOf(r.name), amount: r.amount, frequency: r.frequency,
    due_day: weekly ? weekday(r.nextDay) : r.nextDay - monthRange(m)[0] + 1,
    due_month: weekly || r.frequency === "monthly" ? 0 : bsIndex(m) + 1,
  };
  const it = checkRule(rule);
  const onConflict = replace ? `DO UPDATE SET amount = excluded.amount, frequency = excluded.frequency, due_day = excluded.due_day, due_month = excluded.due_month` : `DO NOTHING`;
  return db.run(
    `INSERT INTO recurring (kind, name, bucket, amount, frequency, due_day, due_month) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (kind, name, bucket) ${onConflict}`,
    it.kind, it.name, it.bucket, it.amount, it.frequency, it.due_day, it.due_month,
  ).changes;
}

/** Only entries of the months written from this file count towards a month. */
function importEntries(db: Db, res: CashewResult, written: Set<number>, replace: boolean, bucketOf: (c: string) => string): number {
  const incomeCats = new Set(res.transactions.filter((t) => t.kind === "income").map((t) => t.category));
  for (const l of res.looks) {
    const bucket = l.saving ? SAVINGS : incomeCats.has(l.name) ? "" : bucketOf(l.name);
    db.run(
      `INSERT INTO categories (name, icon, color, bucket) VALUES (?, ?, ?, ?) ON CONFLICT (name) DO UPDATE SET bucket = excluded.bucket,
         icon = CASE WHEN excluded.icon <> '' AND (icon = '' OR is_default) THEN excluded.icon ELSE icon END,
         color = CASE WHEN excluded.color <> '' AND (color = '' OR is_default) THEN excluded.color ELSE color END, is_default = 0`,
      l.name, l.icon, l.color, bucket,
    );
  }
  // An entry deleted in Cashew disappears here too, and so does what was typed here for a replaced month.
  const ids = new Set(res.transactions.map((t) => `cashew:${t.id}`));
  const span = [...written].map((m) => monthRange(m).map(toISO));
  const inWritten = (date: string) => span.some(([a, b]) => date >= a && date <= b);
  const old = new Map<string, number>();
  for (const e of db.all<{ id: number; date: string; linked: number; external_id: string | null }>(`SELECT id, date, linked, external_id FROM entries`)) {
    const gone = e.external_id === null ? !!e.linked && inWritten(e.date) : e.external_id.startsWith("cashew:") && !ids.has(e.external_id) && (replace || inWritten(e.date));
    if (gone) db.run(`DELETE FROM entries WHERE id = ?`, e.id);
    else if (e.external_id) old.set(e.external_id, e.id);
  }
  let added = 0;
  for (const t of [...res.transactions].sort((a, b) => a.day - b.day)) {
    const ext = `cashew:${t.id}`;
    const linked = written.has(monthOfDay(t.day));
    const bucket = t.kind !== "expense" ? "" : t.saving ? SAVINGS : bucketOf(t.category);
    const vals = [t.kind, t.category, t.name, t.amount, toISO(t.day), t.account, t.toAccount, bucket, t.note, t.goal, linked && t.counted ? 1 : 0] as const;
    const id = old.get(ext);
    if (id === undefined) {
      db.run(`INSERT INTO entries (kind, category, name, amount, date, account, to_account, bucket, note, goal, linked, external_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, ...vals, ext);
      added++;
    } else if (linked) {
      db.run(`UPDATE entries SET kind = ?, category = ?, name = ?, amount = ?, date = ?, account = ?, to_account = ?, bucket = ?, note = ?, goal = ?, linked = ? WHERE id = ?`, ...vals, id);
    }
  }
  // Starter categories nobody used go, so the list looks like the one in Cashew.
  db.run(`DELETE FROM categories WHERE is_default = 1 AND name NOT IN (SELECT category FROM entries) AND name NOT IN (SELECT category FROM month_expenses)`);
  return added;
}

/** Remembers everything as it is now, for "Undo" in Settings. */
export const keepSafetyCopy = (db: Db, now: Date) => setSetting(db, "safety-copy", JSON.stringify(exportBackup(db, now)));
