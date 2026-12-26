/** Rent, salary and subscriptions that repeat, and category limits. Port of `cmd/recurring.go` and `cmd/insights.go`. */
import { bsIndex, isDate, localDay, localISO, monthDays, monthLabel, monthOfDay, monthRange, toDay, toISO, weekday } from "../core/bs";
import { clean, round2 } from "../core/num";
import { SAVINGS } from "../core/predict";
import type { Allowance, RecurringItem } from "../core/types";
import { BUCKET_ORDER } from "../lib/buckets";
import { UserError, type Db } from "./db";
import { moveGoal } from "./goals";
import { isCaptureOn } from "./schema";

type Rule = Omit<RecurringItem, "id">;

function occursIn(it: Rule, m: number): boolean {
  if (it.frequency === "quarterly") return (bsIndex(m) - (it.due_month - 1) + 12) % 3 === 0;
  if (it.frequency === "yearly") return bsIndex(m) === it.due_month - 1;
  return true;
}

/** Every due day of a rule between two days, both included. */
export function dueDays(it: Rule, from: number, to: number): number[] {
  const out: number[] = [];
  if (it.frequency === "weekly") {
    for (let d = from; d <= to; d++) if (weekday(d) === it.due_day) out.push(d);
    return out;
  }
  for (let m = monthOfDay(from); m <= monthOfDay(to); m++) {
    if (!occursIn(it, m)) continue;
    const d = monthRange(m)[0] + Math.min(Math.max(1, it.due_day), monthDays(m)) - 1;
    if (d >= from && d <= to) out.push(d);
  }
  return out;
}

/** What a rule comes to in a month; 0 when it is not due in it. */
export function postingAmount(it: Rule, m: number): number {
  if (it.frequency === "weekly") return it.amount * dueDays(it, ...monthRange(m)).length;
  return occursIn(it, m) ? it.amount : 0;
}

export const monthlyCost = (it: Rule) =>
  it.frequency === "weekly" ? (it.amount * 52) / 12 : it.frequency === "quarterly" ? it.amount / 3 : it.frequency === "yearly" ? it.amount / 12 : it.amount;

export const nextDue = (it: Rule, now: Date): string => {
  const today = localDay(now);
  const [d] = dueDays(it, today, today + 400);
  return d === undefined ? "" : toISO(d);
};

export const loadRules = (db: Db) =>
  db.all<RecurringItem>(`SELECT id, kind, name, bucket, amount, frequency, due_day, due_month, category, account, note, last_day FROM recurring ORDER BY kind, name`);

/** Returns a tidy rule, or throws what is wrong with it. */
export function checkRule(r: Rule): Rule {
  const it = { ...r, name: clean(r.name), amount: round2(r.amount), bucket: r.kind === "income" ? "" : r.bucket };
  if (!it.name) throw new UserError("Give it a name.");
  if (!(it.amount > 0)) throw new UserError("Enter an amount greater than 0.");
  if (it.kind !== "income" && it.kind !== "expense") throw new UserError("Choose a bill or income.");
  if (it.kind === "expense" && !(BUCKET_ORDER as readonly string[]).includes(it.bucket)) throw new UserError("Choose needs, wants or savings.");
  if (!["weekly", "monthly", "quarterly", "yearly"].includes(it.frequency)) throw new UserError("Choose how often it repeats.");
  if (it.frequency === "weekly") {
    if (!(it.due_day >= 0 && it.due_day <= 6)) throw new UserError("Pick a weekday.");
  } else {
    it.due_day ||= 1;
    if (!(it.due_day >= 1 && it.due_day <= 32)) throw new UserError("The day must be between 1 and 32.");
  }
  if (it.frequency === "weekly" || it.frequency === "monthly") it.due_month = 0;
  else if (!(it.due_month >= 1 && it.due_month <= 12)) throw new UserError("Pick the month it is first due.");
  return it;
}

function applyItems(db: Db, monthId: number, m: number, items: Rule[]) {
  for (const it of items) {
    const amount = round2(postingAmount(it, m));
    if (amount <= 0) continue;
    if (it.kind === "income") {
      db.run(`INSERT INTO month_incomes (month_id, source, amount) VALUES (?, ?, ?) ON CONFLICT (month_id, source) DO UPDATE SET amount = ROUND(amount + excluded.amount, 2)`, monthId, it.name, amount);
      db.run(`UPDATE months SET total_net_income = (SELECT ROUND(SUM(amount), 2) FROM month_incomes WHERE month_id = months.id) WHERE id = ?`, monthId);
      continue;
    }
    db.run(`INSERT INTO month_expenses (month_id, category, bucket, amount) VALUES (?, ?, ?, ?) ON CONFLICT (month_id, category, bucket) DO UPDATE SET amount = ROUND(amount + excluded.amount, 2)`, monthId, it.name, it.bucket, amount);
    if (it.bucket === SAVINGS) moveGoal(db, it.name, toISO(monthRange(m)[0]), amount, "recurring");
  }
}

/** Bills added whole at the start of a month. Entries that repeat come on their own day instead: `data/repeats.ts`. */
export const applyRecurring = (db: Db, monthId: number, m: number) => applyItems(db, monthId, m, loadRules(db).filter((r) => !r.last_day));

/** Saves a rule and adds it once to the current month, so it counts from now. */
export function addRule(db: Db, rule: Rule, now: Date) {
  const it = checkRule(rule);
  db.tx(() => {
    if (db.get(`SELECT 1 FROM recurring WHERE kind = ? AND name = ? AND bucket = ?`, it.kind, it.name, it.bucket)) throw new UserError(`${it.name} is already on the list.`);
    db.run(`INSERT INTO recurring (kind, name, bucket, amount, frequency, due_day, due_month) VALUES (?, ?, ?, ?, ?, ?, ?)`, it.kind, it.name, it.bucket, it.amount, it.frequency, it.due_day, it.due_month);
    const m = monthOfDay(localDay(now));
    const month = db.get<{ id: number }>(`SELECT id FROM months WHERE name = ?`, monthLabel(m));
    if (!month || isCaptureOn(db)) return; // then it waits to be checked on its next day
    // A month typed as one income total has no sources yet; keep that total as its own line.
    if (it.kind === "income") keepTypedIncome(db, month.id);
    applyItems(db, month.id, m, [it]);
    db.run(`UPDATE months SET source = '' WHERE id = ?`, month.id);
  });
}

export const dueKey = (r: Pick<Rule, "kind" | "name" | "bucket">) => `due:${r.kind}:${r.name.toLowerCase()}:${r.bucket}:`;

/** Removes a rule, and what it left waiting to be checked. */
export function deleteRule(db: Db, id: number) {
  const r = db.get<Rule>(`SELECT kind, name, bucket FROM recurring WHERE id = ?`, id);
  if (!r) return;
  db.run(`DELETE FROM captured WHERE status = 'waiting' AND SUBSTR(key, 1, LENGTH(?)) = ?`, dueKey(r), dueKey(r));
  db.run(`DELETE FROM recurring WHERE id = ?`, id);
}

/** Income typed as one total has no lines; give it one so the total stays the sum of its parts. */
export function keepTypedIncome(db: Db, monthId: number) {
  db.run(
    `INSERT INTO month_incomes (month_id, source, amount) SELECT id, 'Other income', total_net_income FROM months
     WHERE id = ? AND total_net_income > 0 AND NOT EXISTS (SELECT 1 FROM month_incomes WHERE month_id = months.id)`,
    monthId,
  );
}

// ---- category limits ----

export function listAllowances(db: Db, now: Date): Allowance[] {
  const list = db.all<{ category: string; amount: number; rollover: number; created_on: string }>(`SELECT * FROM allowances ORDER BY category`);
  return list.map((a) => {
    const since = isDate(a.created_on) ? toISO(monthRange(monthOfDay(toDay(a.created_on)))[0]) : "";
    const spent = db.all<{ v: number }>(
      `SELECT COALESCE((SELECT SUM(amount) FROM month_expenses WHERE month_id = m.id AND category = ?), 0) AS v FROM months m WHERE m.start_date BETWEEN ? AND ? ORDER BY m.start_date`,
      a.category, since, localISO(now),
    );
    const now_ = spent.pop()?.v ?? 0;
    // Unspent money carries forward; overspending never carries as debt.
    const carry = a.rollover ? spent.reduce((c, s) => Math.max(0, a.amount + c - s.v), 0) : 0;
    const available = round2(a.amount + carry);
    return { category: a.category, amount: a.amount, rollover: !!a.rollover, carry_in: round2(carry), spent: now_, available, remaining: round2(available - now_) };
  });
}

export function saveAllowance(db: Db, a: { category: string; amount: number; rollover: boolean }, now: Date) {
  const category = clean(a.category);
  if (!category) throw new UserError("Choose a category.");
  if (!(a.amount >= 0)) throw new UserError("Enter an amount.");
  db.run(
    `INSERT INTO allowances (category, amount, rollover, created_on) VALUES (?, ?, ?, ?) ON CONFLICT (category) DO UPDATE SET amount = excluded.amount, rollover = excluded.rollover`,
    category, round2(a.amount), a.rollover ? 1 : 0, localISO(now),
  );
}
export const deleteAllowance = (db: Db, category: string) => db.run(`DELETE FROM allowances WHERE category = ?`, category);
