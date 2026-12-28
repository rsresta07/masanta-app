/**
 * Makes `calendar-cases.json`: made-up budgets before and after a change of calendar. masanta-api keeps the same
 * file as `cmd/testdata/calendar-cases.json`, and both apps must get from `before` to `after`. Run it only when the rules
 * of the change themselves change, then copy the file there:
 *
 *   npx tsx tests/makeCalendarCases.ts 10 tests/calendar-cases.json
 */
import { writeFileSync } from "node:fs";
import { calendar, monthOfDay, toDay, toISO } from "../src/core/bs";
import type { EntryInput } from "../src/core/types";
import { exportBackup, parseBackup, restoreBackup } from "../src/data/backup";
import { changeCalendar } from "../src/data/calendar";
import { UserError } from "../src/data/db";
import { addEntries } from "../src/data/entries";
import { saveGoal } from "../src/data/goals";
import { ensureMonths, loadMonths, updateMonth } from "../src/data/months";
import { addPlanned } from "../src/data/planned";
import { saveDebt } from "../src/data/planner";
import { addRule } from "../src/data/recurring";
import { saveCalendar } from "../src/data/schema";
import { freshDb } from "./nodeDb";

const [count, out] = [Number(process.argv[2]), process.argv[3]];
let seed = 1;
const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const between = (a: number, b: number) => a + Math.floor(random() * (b - a + 1));
const at = (day: number) => new Date(`${toISO(day)}T12:00:00`);

function makeCase(run: number) {
  seed = run * 7919 + 1;
  const db = freshDb();
  const to = run % 2 ? ("nepali" as const) : ("english" as const);
  if (run % 2) saveCalendar(db, "english");
  const today = toDay("2026-12-01") + between(0, 400);
  let day = today - between(20, 110);
  const start = at(day);
  ensureMonths(db, start);
  const first = loadMonths(db, start)[0];
  updateMonth(db, first.id, { ...first, accounts: ["Cash", "eSewa", "LSL", "PCBL", "Khalti", "GFIL"].map((account) => ({ account, amount: 0, currency: "NPR" })) });
  saveGoal(db, { name: "Laptop", target_amount: 90_000, collected_total: 2000, type: "Need", remarks: "", target_date: "" }, start);
  saveDebt(db, { name: "Card", balance: 700, apr: 10, min_payment: 50 }, start);
  addRule(db, { kind: "expense", name: "Rent", bucket: "Fundamentals", amount: 9000, frequency: "monthly", due_day: between(1, 32), due_month: 0 }, start);
  addRule(db, { kind: "expense", name: "School", bucket: "Fundamentals", amount: 4000, frequency: "quarterly", due_day: between(1, 32), due_month: between(1, 12) }, start);
  addRule(db, { kind: "expense", name: "Laptop", bucket: "Future You", amount: 500, frequency: "monthly", due_day: 3, due_month: 0 }, start);
  addRule(db, { kind: "expense", name: "Milk", bucket: "Fundamentals", amount: 70, frequency: "weekly", due_day: 2, due_month: 0 }, start);
  addRule(db, { kind: "income", name: "Salary", bucket: "", amount: 50_000, frequency: "monthly", due_day: 30, due_month: 0 }, start);
  while (day <= today) {
    ensureMonths(db, at(day));
    const amount = between(1, 9000) / (random() < 0.3 ? 7 : 1);
    const e: EntryInput = { kind: "expense", category: ["Food", "Fun"][between(0, 1)], name: "x", amount, date: toISO(day - between(0, 20)), account: ["Cash", "eSewa", "LSL", ""][between(0, 3)], to_account: "", note: "", bucket: "Fundamentals", goal: "" };
    const kind = between(0, 10);
    try {
      if (kind < 4) addEntries(db, [e], {});
      else if (kind === 4) addEntries(db, [{ ...e, amount: -amount / 3 }], {}); // money back
      else if (kind === 5) addEntries(db, [{ ...e, kind: "income", category: "Pay", bucket: "", goal: random() < 0.4 ? "Laptop" : "" }], {});
      else if (kind === 6) addEntries(db, [{ ...e, kind: "transfer", category: "", bucket: "", account: "Cash", to_account: "LSL" }], {});
      else if (kind === 7) addEntries(db, [{ ...e, category: "Laptop", bucket: "Future You" }], {});
      else if (kind === 8) addEntries(db, [{ ...e, kind: random() < 0.5 ? "lent" : "borrowed", category: "", bucket: "", name: "Ram" }], {});
      else if (kind === 9) addEntries(db, [{ ...e, goal: "Laptop", amount: amount / 4 }], {});
      else {
        // The month corrected by hand: its start, a total without entries and an account.
        const m = loadMonths(db, at(day))[0];
        updateMonth(db, m.id, {
          ...m, starting_balance: m.starting_balance + between(-500, 500), budget: between(10, 60) * 1000,
          expenses: [...m.expenses.filter((x) => x.category !== "Tea"), { category: "Tea", bucket: "Fun Bucket", amount: between(1, 900) }],
          accounts: m.accounts.map((a) => (a.account === "eSewa" ? { ...a, amount: between(0, 5000) } : a)),
        });
      }
    } catch (problem) {
      if (!(problem instanceof UserError)) throw problem; // for example more money back than was spent
    }
    day += between(0, 9);
  }
  const now = at(today);
  ensureMonths(db, now);
  saveDebt(db, { name: "Card", balance: 400, apr: 10, min_payment: 50 }, now);
  addPlanned(db, { name: "Trip", category: "Travel", bucket: "Fun Bucket", amount: 5000, month: monthOfDay(today) + between(0, 12) }, now);
  try {
    addEntries(db, [{ kind: "expense", category: "Food", name: "ahead", amount: 99, date: toISO(today + 12), account: "Cash", to_account: "", note: "", bucket: "Fundamentals", goal: "" }], {});
  } catch (problem) {
    if (!(problem instanceof UserError)) throw problem; // the month of that day is not there yet
  }

  const doc = () => {
    const { exported_at: _at, cashew: _m, account_prefs: _p, allowances: _l, tags: _t, ...rest } = exportBackup(db, now);
    // A balance corrected at the start of a month is known only to the phone.
    return { ...rest, months: rest.months.map((m) => ({ ...m, accounts: m.accounts.map(({ start_amount: _s, ...a }) => a) })) };
  };
  const before = doc();
  restoreBackup(db, parseBackup(JSON.stringify(before)), now);
  if ((calendar() === "english") !== !!(run % 2)) throw new Error("the backup lost its calendar");
  changeCalendar(db, to, now);
  const { transactions: _e, loans: _l, categories: _c, ...after } = doc(); // these do not change
  return { now: toISO(today), to, before, after };
}

writeFileSync(out, `[\n${Array.from({ length: count }, (_, i) => JSON.stringify(makeCase(i))).join(",\n")}\n]\n`);
