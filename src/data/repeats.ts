/** Entries that repeat: a new one is added by itself on each due day. The rules are listed under Bills and limits. */
import { bsIndex, localDay, localISO, monthOfDay, monthRange, toDay, toISO, weekday } from "../core/bs";
import type { Custom, EntryInput, Frequency } from "../core/types";
import type { Rates } from "../lib/currency";
import { waitDue } from "./captured";
import { isAutoOn } from "./cashewSync";
import { UserError, type Db } from "./db";
import { checkEntry, insertEntry } from "./entries";
import { getRates } from "./rates";
import { checkRule, dueDays, loadRules } from "./recurring";
import { getSetting, isCaptureOn, setSetting } from "./schema";

/** Saves an entry and repeats it from its own date on, by the chosen calendar. `custom` is for that frequency only. */
export function addRepeating(db: Db, input: EntryInput, frequency: Frequency, rates: Rates, custom?: Custom) {
  const e = checkEntry(input);
  if ((e.kind !== "expense" && e.kind !== "income") || e.amount < 0) throw new UserError("Only spending, income and savings can repeat.");
  if (e.goal) throw new UserError("An entry that uses a goal can't repeat. Choose Just once, or No goal.");
  if (e.kind === "expense" && e.to_account) throw new UserError("Money kept in another account can't repeat. Choose Just once, or keep it in the same account.");
  const day = toDay(e.date);
  const m = monthOfDay(day);
  const it = checkRule({
    kind: e.kind, name: e.name, bucket: e.bucket, amount: e.amount, frequency,
    due_day: frequency === "weekly" ? weekday(day) : day - monthRange(m)[0] + 1, due_month: bsIndex(m) + 1, ...custom, starts_on: e.date,
  });
  db.tx(() => {
    if (db.get(`SELECT 1 FROM recurring WHERE kind = ? AND name = ? AND bucket = ?`, it.kind, it.name, it.bucket)) {
      throw new UserError(`${it.name} already repeats. Give this one another title, or remove the other under Bills and limits.`);
    }
    insertEntry(db, e, rates);
    db.run(
      `INSERT INTO recurring (kind, name, bucket, amount, frequency, due_day, due_month, every, unit, starts_on, category, account, note, last_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      it.kind, it.name, it.bucket, it.amount, it.frequency, it.due_day, it.due_month, it.every, it.unit, it.starts_on, e.category, e.account, e.note, e.date,
    );
  });
}

/**
 * Adds what came due since the app was last open. Call after `ensureMonths`. It never throws, because it runs at
 * every start: an entry that can't be added now (no exchange rate) waits for the next time, and `due-problem`
 * says why.
 */
export function addDue(db: Db, now: Date) {
  const today = localDay(now);
  const cashew = isAutoOn(db); // then Cashew says what was paid, and adding it here too would count it twice
  const check = isCaptureOn(db); // the payment itself may be captured, so the person says which it is
  let problem = "";
  for (const r of loadRules(db)) {
    if (!r.last_day || toDay(r.last_day) >= today) continue;
    try {
      db.tx(() => {
        for (const d of cashew ? [] : dueDays(r, toDay(r.last_day!) + 1, today)) {
          const e: EntryInput = { kind: r.kind, category: r.category || r.name, name: r.name, amount: r.amount, date: toISO(d), account: r.account ?? "", to_account: "", bucket: r.bucket, note: r.note ?? "" };
          const month = db.get<{ id: number }>(`SELECT id FROM months WHERE ? BETWEEN start_date AND end_date`, e.date);
          if (!month) continue;
          if (check) {
            waitDue(db, r, d);
            continue;
          }
          // The account may have been removed since.
          const known = db.get(`SELECT 1 FROM month_accounts WHERE month_id = ? AND account = ?`, month.id, e.account);
          insertEntry(db, known ? e : { ...e, account: "" }, getRates(db));
        }
        db.run(`UPDATE recurring SET last_day = ? WHERE id = ?`, localISO(now), r.id);
      });
    } catch (e) {
      if (!(e instanceof UserError)) console.error(e);
      problem ||= `${r.name} is due but was not added. ${e instanceof UserError ? e.message : "Remove it under Bills and limits and add it again."}`;
    }
  }
  if (problem !== getSetting(db, "due-problem")) setSetting(db, "due-problem", problem);
}
