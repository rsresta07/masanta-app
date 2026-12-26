/** Changing between Nepali and English months. Everything here is made up. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { calendar, dayOfMonth, festivalOf, monthLabel, monthOfDay, monthRange, parseLabel, toDay, type Calendar } from "../src/core/bs";
import { readCashew } from "../src/core/cashew";
import { pickCurrentMonth, type EntryInput } from "../src/core/types";
import { setAccountSavings, updateAccount } from "../src/data/accounts";
import { exportBackup, parseBackup, restoreBackup } from "../src/data/backup";
import { changeCalendar } from "../src/data/calendar";
import { importCashew } from "../src/data/cashewImport";
import { changedMonths } from "../src/data/cashewSync";
import type { Db } from "../src/data/db";
import { addEntries, deleteEntry, listEntries } from "../src/data/entries";
import { listGoals, saveGoal } from "../src/data/goals";
import { createMonth, ensureMonths, loadMonths, updateMonth } from "../src/data/months";
import { addPlanned, listPlanned } from "../src/data/planned";
import { netWorth, saveDebt } from "../src/data/planner";
import { addRule, loadRules, nextDue } from "../src/data/recurring";
import { getSetting } from "../src/data/schema";
import { getWorkspace } from "../src/data/workspace";
import { monthFigures, startedWith } from "../src/lib/money";
import { addMonthsToLabel } from "../src/lib/whatif";
import { summariseYears } from "../src/lib/year";
import { cashewFile } from "./cashewFile";
import { freshDb } from "./nodeDb";

const at = (iso: string) => new Date(`${iso}T12:00:00`);
const NOW = at("2026-12-26"); // 11 Poush 2083
const base: EntryInput = { kind: "expense", category: "Food", name: "", amount: 100, date: "2026-10-20", account: "Bank", to_account: "", bucket: "Fundamentals", note: "" };
const now = (db: Db, d = NOW) => pickCurrentMonth(loadMonths(db, d))!;
const named = (db: Db, name: string) => loadMonths(db, NOW).find((m) => m.name === name)!;
const line = (db: Db, month: string, category: string) => named(db, month).expenses.find((e) => e.category === category)?.amount ?? 0;

/** Kartik to Poush, with entries on both sides of the 1st of an English month, a bill, a goal, a loan and a savings account. */
function busy(): Db {
  const db = freshDb();
  ensureMonths(db, at("2026-10-20"));
  const m = now(db, at("2026-10-20"));
  updateMonth(db, m.id, { ...m, starting_balance: 50_000, budget: 30_000, accounts: [{ account: "Bank", amount: 40_000, currency: "NPR" }, { account: "Safe", amount: 10_000, currency: "NPR" }] });
  setAccountSavings(db, "Safe", true);
  addRule(db, { kind: "expense", name: "Rent", bucket: "Fundamentals", amount: 9000, frequency: "monthly", due_day: 1, due_month: 0 }, at("2026-10-20"));
  addRule(db, { kind: "expense", name: "Insurance", bucket: "Fundamentals", amount: 500, frequency: "yearly", due_day: 5, due_month: 10 }, at("2026-10-20"));
  saveGoal(db, { name: "Laptop", target_amount: 50_000, collected_total: 0, type: "Want", remarks: "", target_date: "" }, at("2026-10-20"));
  saveDebt(db, { name: "Card", balance: 700, apr: 10, min_payment: 50 }, at("2026-10-20"));
  ensureMonths(db, NOW);
  addEntries(db, [
    { ...base, date: "2026-10-20" },
    { ...base, kind: "income", category: "Salary", bucket: "", amount: 20_000, date: "2026-11-05" },
    { ...base, amount: 300, date: "2026-11-10" },
    { ...base, amount: 450, date: "2026-11-30" },
    { ...base, amount: 250, date: "2026-12-02" },
    { ...base, category: "Laptop", bucket: "Future You", amount: 2000, date: "2026-12-05" },
    { ...base, kind: "transfer", category: "", bucket: "", to_account: "Safe", amount: 1500, date: "2026-12-10" },
    { ...base, kind: "lent", category: "", bucket: "", name: "Hari", amount: 600, date: "2026-12-12" },
    { ...base, amount: 800, date: "2026-12-24" },
  ], {});
  updateAccount(db, "Bank", { account: "Bank", amount: 20_000, savings: false, inStart: true }, NOW);
  addPlanned(db, { name: "Trip", category: "Travel", bucket: "Fun Bucket", amount: 5000, month: monthOfDay(toDay("2026-12-26")) + 2 }, NOW);
  return db;
}
/** What must be the same whichever months are used. */
const wealth = (db: Db) => {
  const months = loadMonths(db, NOW);
  const all = (f: (m: (typeof months)[number]) => number) => Math.round(months.reduce((s, m) => s + f(m), 0) * 100) / 100;
  return {
    accounts: months[0].accounts.map((a) => [a.account, a.amount]), closing: months[0].closing_balance, left: Math.round(monthFigures(months[0]).left * 100) / 100,
    income: all((m) => m.total_net_income), lent: all((m) => m.lent), spent: all((m) => monthFigures(m).spent), saved: all((m) => monthFigures(m).saved),
    goals: listGoals(db, NOW).map((g) => [g.name, g.collected_total, g.places]), entries: listEntries(db, { limit: 99 }).total,
  };
};
const shape = (db: Db) => {
  const { exported_at: _at, ...doc } = exportBackup(db, NOW);
  return { ...doc, goal_moves: [] };
};

test("English months follow the ordinary calendar", () => {
  const m = monthOfDay(toDay("2028-02-29"), "english");
  assert.equal(monthLabel(m, "english"), "February 2028");
  assert.deepEqual(monthRange(m, "english"), [toDay("2028-02-01"), toDay("2028-02-29")]);
  assert.equal(monthLabel(m + 11, "english"), "January 2029");
  assert.equal(dayOfMonth(toDay("2026-12-26"), "english"), 26);
  assert.equal(parseLabel("December 2026", "english"), monthOfDay(toDay("2026-12-26"), "english"));
  assert.equal(parseLabel("December 2026"), null);
});

test("changing to English months keeps all the money and puts entries in the month of their date", () => {
  const db = busy();
  const before = wealth(db);
  const worth = netWorth(db, loadMonths(db, NOW), {}).at(-1)!;
  changeCalendar(db, "english", NOW);
  assert.equal(calendar(), "english");
  assert.deepEqual(wealth(db), before);
  assert.deepEqual(loadMonths(db, NOW).map((m) => m.name), ["December 2026", "November 2026", "October 2026"]);
  assert.deepEqual(["October 2026", "November 2026", "December 2026"].map((m) => line(db, m, "Food")), [100, 750, 1050]);
  assert.equal(now(db).name, "December 2026");
  assert.equal(named(db, "November 2026").total_net_income, 20_000);
  assert.equal(named(db, "December 2026").lent, 600);
  assert.equal(line(db, "December 2026", "Laptop"), 2000);
  assert.equal(named(db, "October 2026").budget, 30_000);
  const after = netWorth(db, loadMonths(db, NOW).filter((m) => m.is_current || m.days_left === 0), {}).at(-1)!;
  assert.deepEqual([after.savings, after.debts, after.loans], [worth.savings, worth.debts, worth.loans]);
});

test("a bill without a date is counted once in each month, on whatever day the change is made", () => {
  for (const day of ["2026-12-03", "2026-12-15", "2026-12-16", "2026-12-26", "2026-12-31"]) {
    const db = freshDb();
    ensureMonths(db, at("2026-08-20"));
    addRule(db, { kind: "expense", name: "Rent", bucket: "Fundamentals", amount: 9000, frequency: "monthly", due_day: 1, due_month: 0 }, at("2026-08-20"));
    ensureMonths(db, at(day));
    const had = loadMonths(db, at(day)).length;
    changeCalendar(db, "english", at(day));
    const rents = loadMonths(db, at(day)).map((m) => m.expenses.find((e) => e.category === "Rent")?.amount);
    assert.deepEqual(rents, Array.from({ length: had }, () => 9000), day);
    assert.equal(now(db, at(day)).name, "December 2026");
  }
});

test("money in every new month follows from the one before it", () => {
  const db = busy();
  changeCalendar(db, "english", NOW);
  const months = loadMonths(db, NOW).reverse();
  // The one correction by hand was made in Poush, which began on 16 December.
  const gaps = months.slice(1).map((m, i) => Math.round((m.starting_balance - months[i].closing_balance) * 100) / 100);
  assert.deepEqual(gaps.map((g) => g !== 0), [false, true]);
  const bank = (name: string) => named(db, name).accounts.find((a) => a.account === "Bank")!.amount;
  assert.equal(bank("October 2026"), 39_900);
  assert.equal(bank("November 2026"), 39_900 + 20_000 - 750);
  assert.equal(bank("December 2026"), 20_000);
  assert.equal(startedWith(named(db, "December 2026")), named(db, "December 2026").starting_balance - 10_000); // Safe is not money to spend
});

test("changing back gives the same months as before", () => {
  const db = busy();
  const before = shape(db);
  changeCalendar(db, "english", NOW);
  changeCalendar(db, "nepali", NOW);
  const after = shape(db);
  assert.equal("calendar" in after, false);
  assert.deepEqual(after.months.map((m) => [m.name, m.starting_balance, m.total_net_income, m.lent, m.expenses, m.accounts]), before.months.map((m) => [m.name, m.starting_balance, m.total_net_income, m.lent, m.expenses, m.accounts]));
  assert.deepEqual(after.recurring, before.recurring);
  assert.deepEqual(after.planned, before.planned);
  assert.deepEqual(after.debts, before.debts);
});

test("bills keep their next day, and plans their distance from now", () => {
  const db = busy();
  const due = () => loadRules(db).map((r) => [r.name, nextDue(r, NOW)]);
  const before = due();
  changeCalendar(db, "english", NOW);
  assert.deepEqual(due(), before);
  assert.equal(loadRules(db).find((r) => r.name === "Rent")!.due_day, 15);
  assert.equal(listPlanned(db, NOW)[0].month, "February 2027");
});

test("entries can be added and deleted after the change", () => {
  const db = busy();
  changeCalendar(db, "english", NOW);
  const before = wealth(db);
  const [id] = addEntries(db, [{ ...base, category: "Laptop", bucket: "Future You", amount: 70, date: "2026-11-02" }], {});
  deleteEntry(db, id, {});
  assert.deepEqual(wealth(db), before);
  for (const e of listEntries(db, { limit: 99 }).items) deleteEntry(db, e.id, {});
  assert.ok(loadMonths(db, NOW).every((m) => m.expenses.every((e) => e.category === "Rent") && m.lent === 0 && m.total_net_income === 0));
  assert.equal(listGoals(db, NOW)[0].collected_total, 0);
});

test("an entry dated ahead makes its month, with the bills of that month", () => {
  const db = busy();
  addEntries(db, [{ ...base, amount: 999, date: "2027-01-03" }], {}); // still Poush, but already January
  const had = wealth(db);
  changeCalendar(db, "english", NOW);
  assert.deepEqual([line(db, "January 2027", "Food"), line(db, "January 2027", "Rent")], [999, 9000]);
  assert.equal(now(db).accounts.find((a) => a.account === "Bank")!.amount, 20_000);
  assert.deepEqual(wealth(db).accounts, had.accounts);
  ensureMonths(db, at("2027-01-01"));
  assert.equal(line(db, "January 2027", "Rent"), 9000);
});

test("Cashew goes on updating the months it wrote, and leaves alone what was changed here", () => {
  const db = freshDb();
  const day = at("2026-10-30");
  const opt = { existing: "keep" as const, buckets: {}, transactions: true, goals: true, recurring: true, limits: true };
  importCashew(db, readCashew(cashewFile(), day), opt, day);
  addEntries(db, [{ ...base, date: "2026-10-25" }], {});
  changeCalendar(db, "english", day);
  const figures = () => loadMonths(db, day).filter((m) => m.total_net_income).map((m) => [m.name, m.total_net_income, monthFigures(m).spent, m.accounts.map((a) => a.amount)]);
  const before = figures();
  assert.deepEqual(before.map((r) => r[1]), Array.from({ length: 8 }, () => 80_000));
  assert.ok(changedMonths(db).join() === "October 2026");
  const n = importCashew(db, readCashew(cashewFile(), day), opt, day);
  assert.equal(n.transactions, 0);
  assert.deepEqual(figures().map((r) => r.slice(0, 3)), before.map((r) => r.slice(0, 3)));
  assert.deepEqual(figures()[0], before[0]);
});

test("money back in the next month never makes a category negative", () => {
  const db = busy();
  addEntries(db, [{ ...base, category: "Shoes", amount: 500, date: "2026-12-28" }, { ...base, category: "Shoes", amount: -200, date: "2027-01-04" }], {});
  const spent = wealth(db).spent;
  changeCalendar(db, "english", NOW);
  assert.equal(wealth(db).spent, spent + 9500); // January's rent and insurance
  assert.deepEqual([line(db, "December 2026", "Shoes"), line(db, "January 2027", "Shoes")], [300, 0]);
});

test("totals typed without entries stay, also a lower one", () => {
  const db = busy();
  const m = named(db, "Mangsir 2083");
  updateMonth(db, m.id, { ...m, starting_balance: m.starting_balance, incomes: [], total_net_income: 1234, expenses: [{ category: "Food", bucket: "Fundamentals", amount: 60 }] });
  const before = wealth(db);
  changeCalendar(db, "english", NOW);
  assert.deepEqual(wealth(db), before);
  assert.ok(loadMonths(db, NOW).every((x) => x.expenses.every((e) => e.amount > 0 || e.bucket === "Future You")));
});

test("the change can be undone, and a backup remembers its calendar", () => {
  const db = busy();
  const before = shape(db);
  changeCalendar(db, "english", NOW);
  const english = JSON.stringify(exportBackup(db, NOW));
  restoreBackup(db, parseBackup(getSetting(db, "safety-copy")), NOW);
  assert.equal(calendar(), "nepali");
  assert.deepEqual(shape(db).months, before.months);

  const other = freshDb();
  restoreBackup(other, parseBackup(english), NOW);
  assert.equal(calendar(), "english");
  assert.equal(getSetting(other, "calendar"), "english");
  ensureMonths(other, at("2027-02-02"));
  assert.equal(loadMonths(other, at("2027-02-02"))[0].name, "February 2027");
  // The web app drops fields it does not know; the names still tell.
  const { calendar: _c, ...bare } = JSON.parse(english) as Record<string, unknown>;
  assert.equal(parseBackup(JSON.stringify(bare)).calendar, "english");
});

test("a change that fails leaves everything as it was", () => {
  const db = busy();
  const m = now(db);
  addEntries(db, [{ ...base, date: "2027-01-03" }], {}); // has to be taken out of December's balance
  db.run(`UPDATE month_accounts SET currency = 'USD' WHERE month_id = ? AND account = 'Bank'`, m.id); // and there is no rate
  const before = shape(db);
  assert.throws(() => changeCalendar(db, "english", NOW), /exchange rate/);
  assert.equal(calendar(), "nepali");
  assert.equal(getSetting(db, "calendar"), "");
  assert.deepEqual(shape(db), before);
});

test("a month prepared ahead moves along, and an empty app can change too", () => {
  const db = busy();
  createMonth(db, monthOfDay(toDay("2027-01-20")));
  const before = wealth(db);
  changeCalendar(db, "english", NOW);
  assert.deepEqual(wealth(db), before);
  assert.equal(line(db, "January 2027", "Rent"), 9000);
  const empty = freshDb();
  ensureMonths(empty, NOW);
  changeCalendar(empty, "english", NOW);
  assert.deepEqual(loadMonths(empty, NOW).map((m) => m.name), ["December 2026"]);
});

test("the forecast, the year and goal dates use the chosen months", () => {
  const db = busy();
  changeCalendar(db, "english", NOW);
  assert.equal(getWorkspace(db, NOW).prediction?.next_month, "January 2027");
  assert.deepEqual(summariseYears(loadMonths(db, NOW), "bs").map((y) => [y.label, y.rows.length]), [["2026", 3]]);
  assert.equal(addMonthsToLabel("December 2026", 2), "February 2027");
  assert.equal(festivalOf(monthOfDay(toDay("2026-10-21"))).name, "Dashain");
  assert.equal(festivalOf(monthOfDay(toDay("2026-11-08"))).name, "Tihar");
});

test("the shared budgets come out as in masanta-api", () => {
  const cases = JSON.parse(readFileSync(process.env.CALENDAR_CASES ?? new URL("./calendar-cases.json", import.meta.url), "utf8")) as { now: string; to: Calendar; before: unknown; after: Record<string, unknown> }[];
  for (const c of cases) {
    const db = freshDb();
    restoreBackup(db, parseBackup(JSON.stringify(c.before)), at(c.now));
    changeCalendar(db, c.to, at(c.now));
    const got = JSON.parse(JSON.stringify(exportBackup(db, at(c.now)))) as Record<string, unknown>;
    for (const key of Object.keys(c.after)) assert.deepEqual(got[key], c.after[key], `${c.now} ${key}`);
  }
});
