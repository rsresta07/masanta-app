/** Everything here is made up. Never put real entries or a real Cashew file in this folder. */
import assert from "node:assert/strict";
import test from "node:test";
import { bsMonth, localDay, monthDays, monthLabel, monthOfDay, monthRange, parseLabel, toDay } from "../src/core/bs";
import { readCashew } from "../src/core/cashew";
import { pickCurrentMonth, type EntryInput } from "../src/core/types";
import { backupDue, backupWarning, exportBackup, parseBackup, restoreBackup } from "../src/data/backup";
import { importCashew, previewCashew, type CashewOptions } from "../src/data/cashewImport";
import { changedMonths, chosenParts, lastExport, rememberImport, setAuto, updateFromCashew } from "../src/data/cashewSync";
import { UserError, type Db } from "../src/data/db";
import { addAccount, removeAccount, setAccountHidden, setAccountSavings, updateAccount } from "../src/data/accounts";
import { addEntries, deleteEntry, getEntry, goalEntries, listEntries, listLoans, listTitles, updateEntry } from "../src/data/entries";
import { deleteGoal, listGoals, moveGoalMoney, saveGoal } from "../src/data/goals";
import { ensureMonths, loadMonths, updateMonth } from "../src/data/months";
import { addPlanned, listPlanned, payPlanned } from "../src/data/planned";
import { addRule, deleteAllowance, deleteRule, listAllowances, loadRules, saveAllowance } from "../src/data/recurring";
import { getSetting, setSetting } from "../src/data/schema";
import { listDebts, netWorth, saveDebt } from "../src/data/planner";
import { addDue, addRepeating } from "../src/data/repeats";
import { getWorkspace } from "../src/data/workspace";
import { loanIsOpen, loanState } from "../src/lib/loans";
import { monthFigures, startedWith } from "../src/lib/money";
import { matchTitle, suggest, suggestionsFor } from "../src/lib/titles";
import { cashewFile } from "./cashewFile";
import { freshDb, nodeDb } from "./nodeDb";

const NOW = new Date(2026, 9, 30, 12);
const RATES = {};
const ALL: CashewOptions = { existing: "keep", buckets: {}, transactions: true, goals: true, recurring: true, limits: true };

/** A database with the current month and two accounts holding money. */
function ready(): Db {
  const db = freshDb();
  ensureMonths(db, NOW);
  const m = month(db);
  updateMonth(db, m.id, { ...m, accounts: [{ account: "Bank", amount: 1000, currency: "NPR" }, { account: "Cash", amount: 200, currency: "NPR" }] });
  return db;
}
const month = (db: Db) => pickCurrentMonth(loadMonths(db, NOW))!;
const account = (db: Db, name: string) => month(db).accounts.find((a) => a.account === name)?.amount;
const lunch: EntryInput = { kind: "expense", category: "Food", name: "Lunch", amount: 150, date: "2026-10-30", account: "Bank", to_account: "", bucket: "Fundamentals", note: "" };
/** What must be the same again after an entry is added and taken out. */
const totals = (db: Db) => {
  const m = month(db);
  return { income: m.total_net_income, spent: m.expenses.reduce((s, e) => s + e.amount, 0), accounts: m.accounts.map((a) => [a.account, a.amount]) };
};

test("Nepali months follow each other without gaps", () => {
  assert.equal(monthLabel(monthOfDay(toDay("2026-04-14"))), "Baisakh 2083");
  for (let m = bsMonth(2080, 0); m < bsMonth(2090, 0); m++) {
    const [start, end] = monthRange(m);
    assert.equal(end - start + 1, monthDays(m));
    assert.equal(monthRange(m + 1)[0], end + 1);
    assert.equal(monthOfDay(start), m);
    assert.equal(monthOfDay(end), m);
    assert.equal(parseLabel(monthLabel(m)), m);
  }
  assert.ok(Number.isNaN(toDay("2026-02-30")));
});

test("a new app has no accounts until the person adds one, and later months keep only those", () => {
  const db = freshDb();
  ensureMonths(db, NOW);
  assert.deepEqual(month(db).accounts, []);
  const later = (days: number) => new Date(NOW.getTime() + days * 86_400_000);
  ensureMonths(db, later(35));
  assert.deepEqual(loadMonths(db, later(35))[0].accounts, []);
  addAccount(db, { account: "Bank", amount: 500, currency: "NPR", savings: false, inStart: true }, later(35));
  ensureMonths(db, later(70));
  assert.deepEqual(loadMonths(db, later(70))[0].accounts.map((a) => [a.account, a.amount]), [["Bank", 500]]);
});

test("an entry changes the month and the account, and deleting it changes them back", () => {
  const db = ready();
  const before = totals(db);
  const [id] = addEntries(db, [lunch], RATES);
  assert.equal(account(db, "Bank"), 850);
  assert.equal(totals(db).spent, 150);
  updateEntry(db, id, { ...lunch, amount: 100, account: "Cash" }, RATES);
  assert.equal(account(db, "Bank"), 1000);
  assert.equal(account(db, "Cash"), 100);
  assert.equal(totals(db).spent, 100);
  deleteEntry(db, id, RATES);
  assert.deepEqual(totals(db), before);
  assert.equal(getEntry(db, id), null);
});

test("a transfer moves money and is not spending", () => {
  const db = ready();
  const [id] = addEntries(db, [{ ...lunch, kind: "transfer", category: "", bucket: "", to_account: "Cash" }], RATES);
  assert.deepEqual([account(db, "Bank"), account(db, "Cash"), totals(db).spent], [850, 350, 0]);
  deleteEntry(db, id, RATES);
  assert.deepEqual([account(db, "Bank"), account(db, "Cash")], [1000, 200]);
});

test("a refund lowers its category", () => {
  const db = ready();
  addEntries(db, [lunch, { ...lunch, amount: -50 }], RATES);
  assert.equal(totals(db).spent, 100);
  assert.equal(account(db, "Bank"), 900);
});

test("a wrong entry is refused and nothing of the batch is kept", () => {
  const db = ready();
  const before = totals(db);
  for (const bad of [{ amount: 0 }, { amount: NaN }, { date: "2026-13-01" }, { category: " " }, { bucket: "Other" }]) {
    assert.throws(() => addEntries(db, [lunch, { ...lunch, ...bad }], RATES), UserError);
  }
  assert.deepEqual(totals(db), before);
  assert.equal(listEntries(db, { limit: 10 }).total, 0);
});

test("searching text with special characters finds only that text", () => {
  const db = ready();
  addEntries(db, [lunch, { ...lunch, name: "50% off" }], RATES);
  assert.equal(listEntries(db, { search: "%", limit: 10 }).total, 1);
  assert.equal(listEntries(db, { search: "lunch", kind: "income", limit: 10 }).total, 0);
});

test("money saved is listed under savings, never under spending", () => {
  const db = ready();
  addEntries(db, [lunch, { ...lunch, category: "Laptop", name: "Laptop", amount: 500, bucket: "Future You" }], RATES);
  const spending = listEntries(db, { kind: "expense", limit: 10 });
  assert.deepEqual([spending.total, spending.spent, spending.saved], [1, 150, 0]);
  assert.deepEqual(listEntries(db, { kind: "saving", limit: 10 }).items.map((e) => e.name), ["Laptop"]);
  assert.equal(listEntries(db, { limit: 10 }).spent, 150);
});

test("goal money leaves the account and can come back", () => {
  const db = ready();
  saveGoal(db, { name: "Laptop", target_amount: 5000, collected_total: 0, target_date: "", remarks: "", type: "Need" }, NOW);
  moveGoalMoney(db, { goal: "Laptop", account: "Bank", amount: 400, toGoal: true }, RATES, NOW);
  assert.equal(listGoals(db, NOW)[0].collected_total, 400);
  assert.equal(account(db, "Bank"), 600);
  moveGoalMoney(db, { goal: "Laptop", account: "Bank", amount: 400, toGoal: false }, RATES, NOW);
  assert.equal(listGoals(db, NOW)[0].collected_total, 0);
  assert.equal(account(db, "Bank"), 1000);
});

test("goal money can be kept in another account than it came from", () => {
  const db = ready();
  saveGoal(db, { name: "Laptop", target_amount: 5000, collected_total: 0, target_date: "", remarks: "", type: "Need" }, NOW);
  const goal = () => structuredClone(listGoals(db, NOW)[0]);
  const e: EntryInput = { ...lunch, category: "Laptop", name: "", amount: 500, bucket: "Future You", to_account: "Cash" };
  const [id] = addEntries(db, [e], RATES);
  assert.deepEqual([account(db, "Bank"), account(db, "Cash")], [500, 200]); // goal money sits on top of an account
  assert.deepEqual(goal().places, [{ account: "Cash", amount: 500 }]);
  assert.deepEqual(goal().sources, [{ account: "Bank", amount: 500 }]);

  updateEntry(db, id, { ...e, amount: 300, to_account: "bank" }, RATES); // the same account as it came from
  assert.equal(getEntry(db, id)!.to_account, "");
  assert.deepEqual(goal().places, [{ account: "Bank", amount: 300 }]);
  updateEntry(db, id, { ...e, amount: 300 }, RATES);
  assert.deepEqual(goal().places, [{ account: "Cash", amount: 300 }]);

  moveGoalMoney(db, { goal: "Laptop", account: "Bank", amount: 100, toGoal: false, keepIn: "Cash" }, RATES, NOW);
  assert.deepEqual([account(db, "Bank"), account(db, "Cash")], [800, 200]);
  assert.deepEqual(goal().places, [{ account: "Cash", amount: 200 }]);
  moveGoalMoney(db, { goal: "Laptop", account: "Bank", amount: 200, toGoal: true }, RATES, NOW);
  deleteEntry(db, id, RATES);
  assert.equal(goal().collected_total, 100);
  assert.deepEqual(goal().places, [{ account: "Bank", amount: 100 }]);
  assert.equal(account(db, "Bank"), 900);

  assert.throws(() => addEntries(db, [{ ...e, to_account: "Wallet" }], RATES), /no account called Wallet/);
  assert.throws(() => addEntries(db, [{ ...e, category: "Rainy days" }], RATES), /Choose a goal/);
  assert.throws(() => addRepeating(db, e, "monthly", RATES), /can't repeat/);
  assert.equal(account(db, "Bank"), 900);
  assert.equal(getEntry(db, addEntries(db, [{ ...lunch, to_account: "Cash" }], RATES)[0])!.to_account, ""); // spending is kept nowhere
});

test("a planned cost counts next month, and paying it turns it into an entry", () => {
  const db = ready();
  const next = monthOfDay(localDay(NOW)) + 1;
  addPlanned(db, { name: "Trip", category: "Travel", bucket: "Fun Bucket", amount: 500, month: next }, NOW);
  assert.equal(getWorkspace(db, NOW).prediction.planned_total, 500);
  payPlanned(db, listPlanned(db, NOW)[0].id, { amount: 450, date: "2026-10-30", account: "Bank" }, RATES);
  assert.equal(listPlanned(db, NOW).length, 0);
  assert.equal(account(db, "Bank"), 550);
});

test("a new month starts by itself with the balances and bills of the last one", () => {
  const db = ready();
  addRule(db, { kind: "expense", name: "Rent", bucket: "Fundamentals", amount: 300, frequency: "monthly", due_day: 1, due_month: 1 }, NOW);
  const later = new Date(2026, 10, 30, 12);
  ensureMonths(db, later);
  ensureMonths(db, later);
  const months = loadMonths(db, later);
  const now = pickCurrentMonth(months)!;
  assert.equal(now.name, monthLabel(monthOfDay(localDay(later))));
  assert.equal(new Set(months.map((m) => m.name)).size, months.length);
  assert.equal(now.accounts.length, 2);
  assert.equal(now.expenses.find((e) => e.category === "Rent")?.amount, 300);
});

test("a Cashew file becomes months, a forecast and right balances", () => {
  const db = freshDb();
  ensureMonths(db, NOW);
  const data = readCashew(cashewFile(), NOW);
  assert.equal(data.transfers, 2);
  assert.equal(data.unpaid, 1);
  const preview = previewCashew(db, data);
  assert.equal(preview.categories.find((c) => c.name === "Groceries")?.bucket, "Fundamentals");
  assert.equal(loadMonths(db, NOW).length, 1, "a preview must not save anything");

  importCashew(db, data, ALL, NOW);
  const { prediction, outlook } = getWorkspace(db, NOW);
  assert.ok(prediction.predicted_total_expense > 15000 && prediction.predicted_total_expense < 32000, String(prediction.predicted_total_expense));
  assert.ok(prediction.low_total_expense <= prediction.predicted_total_expense && prediction.high_total_expense >= prediction.predicted_total_expense);
  assert.ok(outlook && outlook.projected >= outlook.spent);
  const spent = 8 * 23000 + [2, 3, 4, 5, 6, 7, 8, 9].reduce((s, m) => s + m * 100, 0);
  assert.equal(account(db, "Bank"), 8 * 80000 - spent - 5000);
  assert.equal(account(db, "Cash"), 5000);
});

test("importing the same Cashew file twice adds nothing", () => {
  const db = freshDb();
  ensureMonths(db, NOW);
  importCashew(db, readCashew(cashewFile(), NOW), ALL, NOW);
  const before = { totals: totals(db), entries: listEntries(db, { limit: 999 }).total };
  const again = importCashew(db, readCashew(cashewFile(), NOW), ALL, NOW);
  assert.equal(again.transactions, 0);
  assert.deepEqual({ totals: totals(db), entries: listEntries(db, { limit: 999 }).total }, before);
});

test("an account chosen as savings is not money to spend", () => {
  const file = cashewFile();
  file.run(`INSERT INTO wallets VALUES ('w3', 'RD', 'npr')`);
  [new Date(2026, 8, 27, 12), new Date(2026, 9, 22, 12)].forEach((d, i) => {
    for (const [wallet, amount] of [["w1", -2000], ["w3", 2000]] as const)
      file.run(`INSERT INTO transactions VALUES (?, '', '', '0', ?, ?, ?, ?, 1, 0)`, `rd${i}${wallet}`, wallet, amount, d.getTime() / 1000, amount > 0 ? 1 : 0);
  });
  const data = readCashew(file, NOW);
  assert.deepEqual(data.savingsAccounts, ["RD"]);
  const db = freshDb();
  importCashew(db, data, { ...ALL, savings_accounts: [] }, NOW);
  const all = monthFigures(month(db));
  assert.equal(all.saved, 0);

  setAccountSavings(db, "rd", true);
  const m = month(db);
  const f = monthFigures(m);
  assert.equal(startedWith(m), m.starting_balance - 2000, "what was already in RD is not in the start");
  assert.equal(f.saved, 2000);
  assert.equal(f.left, all.left - 4000);
  assert.equal(account(db, "RD"), 4000, "the account keeps its money");

  // Paying from savings is spending, and leaves the money to spend as it was.
  addEntries(db, [{ ...lunch, amount: 500, account: "RD" }], RATES);
  const after = monthFigures(month(db));
  assert.deepEqual([after.spent, after.saved, after.left], [f.spent + 500, 1500, f.left]);

  // The choice survives another import and a backup.
  importCashew(db, data, ALL, NOW);
  setAccountSavings(db, "RD", false);
  importCashew(db, data, ALL, NOW);
  assert.equal(monthFigures(month(db)).saved, 0);
  setAccountSavings(db, "RD", true);
  const copy = freshDb();
  restoreBackup(copy, parseBackup(JSON.stringify(exportBackup(db, NOW))), NOW);
  assert.deepEqual(monthFigures(month(copy)), monthFigures(month(db)));
});

test("accounts can be added, corrected, renamed and removed without inventing income or spending", () => {
  const db = ready();
  const show = () => {
    const m = month(db);
    const f = monthFigures(m);
    return [startedWith(m), f.spent, f.saved, f.left];
  };
  const [start] = show();
  const bank = { account: "New bank", amount: 500, currency: "NPR", savings: false, inStart: true };
  addAccount(db, bank, NOW);
  assert.deepEqual(show(), [start + 500, 0, 0, start + 500]);
  assert.throws(() => addAccount(db, { ...bank, account: "new BANK" }, NOW), /already/);
  addAccount(db, { ...bank, account: "Counted before", inStart: false }, NOW);
  addAccount(db, { ...bank, account: "RD", amount: 12000, savings: true }, NOW);
  assert.deepEqual(show(), [start + 500, 0, 0, start + 500], "money already in savings is not saved this month");

  updateAccount(db, "RD", { account: "Fixed deposit", amount: 12500, savings: true, inStart: true }, NOW);
  assert.deepEqual(show(), [start + 500, 0, 0, start + 500], "a correction is not a deposit");
  addEntries(db, [{ ...lunch, kind: "transfer", category: "", name: "Move", bucket: "", amount: 100, account: "Bank", to_account: "Fixed deposit" }], RATES);
  assert.deepEqual(show(), [start + 500, 0, 100, start + 400]);
  addEntries(db, [{ ...lunch, account: "New bank" }], RATES);
  updateAccount(db, "New bank", { account: "Old bank", amount: 300, savings: false, inStart: true }, NOW);
  assert.deepEqual(show(), [start + 450, 150, 100, start + 200]);
  assert.equal(listEntries(db, { search: "Lunch", limit: 5 }).items[0].account, "Old bank");

  const copy = freshDb();
  restoreBackup(copy, parseBackup(JSON.stringify(exportBackup(db, NOW))), NOW);
  assert.deepEqual(monthFigures(month(copy)), monthFigures(month(db)));

  const left = show()[3];
  removeAccount(db, "Fixed deposit", NOW);
  assert.equal(account(db, "Fixed deposit"), undefined);
  assert.equal(show()[3], left, "removing savings does not give money to spend");

  // The next month starts from here, and an account that was removed can come back.
  addAccount(db, { ...bank, account: "Fixed deposit", amount: 10, savings: true }, NOW);
  const before = show()[3];
  const later = new Date(2026, 10, 25, 12);
  ensureMonths(db, later);
  assert.equal(startedWith(pickCurrentMonth(loadMonths(db, later))!), before);
});

test("an account left out of Home still counts, and stays so after a rename and a backup", () => {
  const db = ready();
  addAccount(db, { account: "RD", amount: 500, currency: "NPR", savings: true, inStart: true }, NOW);
  const before = monthFigures(month(db));
  const hidden = (d: Db) => month(d).accounts.filter((a) => a.hidden).map((a) => [a.account, a.savings]);
  assert.deepEqual(hidden(db), []);
  setAccountHidden(db, "rd", true);
  assert.deepEqual(hidden(db), [["RD", true]], "it is still savings");
  assert.deepEqual(monthFigures(month(db)), before);
  updateAccount(db, "RD", { account: "Deposit", amount: 500, savings: true, inStart: true }, NOW);
  const copy = freshDb();
  restoreBackup(copy, parseBackup(JSON.stringify(exportBackup(db, NOW))), NOW);
  assert.deepEqual(hidden(copy), [["Deposit", true]]);
  setAccountHidden(copy, "Deposit", false);
  assert.deepEqual(hidden(copy), []);
});

test("money lent is not spending, and can be given back in parts", () => {
  const db = ready();
  const before = monthFigures(month(db));
  const loan: EntryInput = { ...lunch, kind: "lent", category: "", bucket: "", name: "Ram", amount: 300 };
  addEntries(db, [loan], RATES);
  const f = monthFigures(month(db));
  assert.deepEqual([f.spent, f.saved, f.lent, f.left], [0, 0, 300, before.left - 300]);
  assert.equal(account(db, "Bank"), 700);
  addEntries(db, [{ ...loan, name: "ram", amount: -100 }], RATES);
  assert.deepEqual(listLoans(db).map((l) => [l.person, l.amount]), [["Ram", 200]]);
  assert.throws(() => addEntries(db, [{ ...loan, amount: -201 }], RATES), /more than you lent/);
  const copy = freshDb();
  restoreBackup(copy, parseBackup(JSON.stringify(exportBackup(db, NOW))), NOW);
  assert.deepEqual([monthFigures(month(copy)), listLoans(copy)], [monthFigures(month(db)), listLoans(db)]);
  addEntries(db, [{ ...loan, amount: -200 }], RATES);
  assert.deepEqual(listLoans(db), []);
  assert.deepEqual(monthFigures(month(db)).left, before.left);
});

test("a goal can pay for something: it is spending, and the money to spend stays", () => {
  const db = ready();
  saveGoal(db, { name: "Emergency", target_amount: 0, collected_total: 0, target_date: "", remarks: "", type: "Need" }, NOW);
  addEntries(db, [{ ...lunch, category: "Emergency", name: "", bucket: "Future You", amount: 400 }], RATES);
  const f = monthFigures(month(db));
  assert.deepEqual(listGoals(db, NOW)[0].places.map((p) => [p.account, p.amount]), [["Bank", 400]]);
  assert.deepEqual(listGoals(db, NOW)[0].sources.map((p) => [p.account, p.amount]), [["Bank", 400]]);
  assert.equal(month(db).accounts.find((a) => a.account === "Bank")?.in_goals, 400);
  const [id] = addEntries(db, [{ ...lunch, goal: "Emergency" }], RATES);
  const g = monthFigures(month(db));
  assert.deepEqual([g.spent, g.saved, g.left], [f.spent + 150, f.saved - 150, f.left]);
  assert.equal(account(db, "Bank"), 600);
  assert.deepEqual([listGoals(db, NOW)[0].collected_total, listGoals(db, NOW)[0].places[0].amount], [250, 250]);
  assert.equal(goalEntries(db, "Emergency", 9).length, 2);
  assert.throws(() => addEntries(db, [{ ...lunch, amount: 251, goal: "Emergency" }], RATES), /not enough money in Emergency/);
  deleteEntry(db, id, RATES);
  assert.deepEqual([monthFigures(month(db)), listGoals(db, NOW)[0].collected_total], [f, 400]);
});

test("a repeating entry is added on each due day, once", () => {
  const db = ready();
  addRepeating(db, { ...lunch, category: "Fun", name: "Netflix", bucket: "Fun Bucket", amount: 50, date: "2026-10-28" }, "weekly", RATES);
  const list = () => listEntries(db, { search: "Netflix", limit: 99 }).items.map((e) => e.date);
  addDue(db, NOW);
  assert.deepEqual(list(), ["2026-10-28"]);
  const later = new Date(2026, 10, 25, 12);
  ensureMonths(db, later);
  addDue(db, later);
  addDue(db, later);
  assert.deepEqual(list(), ["2026-11-25", "2026-11-18", "2026-11-11", "2026-11-04", "2026-10-28"]);
  assert.equal(pickCurrentMonth(loadMonths(db, later))!.accounts.find((a) => a.account === "Bank")?.amount, 750);
  assert.throws(() => addRepeating(db, { ...lunch, category: "Fun", name: "Netflix", bucket: "Fun Bucket" }, "monthly", RATES), /already repeats/);
});

test("Cashew goals, loans and transfers all arrive", () => {
  const file = cashewFile();
  file.exec(`
    CREATE TABLE objectives (objective_pk TEXT, name TEXT, amount REAL, end_date INTEGER, wallet_fk TEXT, archived INTEGER, income INTEGER, type INTEGER);
    INSERT INTO objectives VALUES ('g1', 'Emergency', 9000, NULL, 'w1', 0, 1, 0);
    ALTER TABLE transactions ADD COLUMN objective_fk TEXT;
    ALTER TABLE transactions ADD COLUMN paired_transaction_fk TEXT;
    ALTER TABLE transactions ADD COLUMN type INTEGER;`);
  const at = (d: number) => new Date(2026, 9, d, 12).getTime() / 1000;
  const plain = readCashew(file, NOW);
  const add = (id: string, name: string, cat: string, wallet: string, amount: number, day: number, x: { goal?: string; pair?: string; type?: number; paid?: number } = {}) =>
    file.run(`INSERT INTO transactions VALUES (?, ?, '', ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`, id, name, cat, wallet, amount, at(day), amount > 0 ? 1 : 0, x.paid ?? 1, x.goal ?? null, x.pair ?? null, x.type ?? null);
  add("m1", "Out", "0", "w1", -1000, 21, { pair: "m2" });
  add("m2", "In", "0", "w2", 1000, 21, { goal: "g1" });
  add("s1", "Taxi", "2", "w2", -250, 22, { goal: "g1" });
  add("l1", "Ram lent", "2", "w1", -300, 23, { type: 3 });
  add("l2", "Sita borrowed", "2", "w1", 80, 23, { type: 4, paid: 0 });
  add("p1", "Out", "0", "w1", -40, 24, { pair: "p2" });
  add("p2", "In", "0", "w2", 40, 24);
  const db = freshDb();
  const bare = freshDb();
  importCashew(bare, plain, { ...ALL, savings_accounts: [] }, NOW);
  importCashew(db, readCashew(file, NOW), { ...ALL, savings_accounts: [] }, NOW);
  const [f, was] = [monthFigures(month(db)), monthFigures(month(bare))];
  assert.equal(startedWith(month(db)), startedWith(month(bare)), "nothing hides in the start of the month");
  assert.deepEqual([f.spent, f.saved, f.lent, f.left], [was.spent + 250, 750, 300, was.left - 1300]);
  const [goal] = listGoals(db, NOW);
  assert.deepEqual([goal.collected_total, goal.places.map((p) => [p.account, p.amount])], [750, [["Cash", 750]]]);
  assert.equal(goalEntries(db, "Emergency", 9).find((e) => e.amount === 1000)?.account, "Bank", "it says where the money came from");
  assert.deepEqual(listLoans(db).map((l) => [l.kind, l.person, l.amount]), [["lent", "Ram", 300]]);
  assert.equal(listEntries(db, { kind: "loan", limit: 9 }).total, 2);
  assert.ok(listEntries(db, { kind: "transfer", limit: 9 }).items.some((e) => e.account === "Bank" && e.to_account === "Cash" && e.amount === 40));
  assert.ok(listEntries(db, { kind: "transfer", limit: 9 }).items.some((e) => e.linked && e.account === "Bank" && e.to_account === "Cash" && e.amount === 5000), "two corrections of the same amount are one transfer");
});

test("newer Cashew exports are brought in by themselves, and changes made here are kept", () => {
  const cashew = cashewFile();
  const buy = (id: string, amount: number, date: Date) =>
    cashew.run(`INSERT INTO transactions VALUES (?, '', '', '1', 'w1', ?, ?, 0, 1, 0)`, id, -amount, date.getTime() / 1000);
  const groceries = (db: Db, now = NOW) => pickCurrentMonth(loadMonths(db, now))!.expenses.filter((e) => e.category === "Groceries");
  const file = (n: number) => ({ name: `cashew-${n}.sql`, modified: n });
  const db = freshDb();
  ensureMonths(db, NOW);
  assert.throws(() => updateFromCashew(db, readCashew(cashew, NOW), file(1), NOW), UserError, "the first one is checked by the person");

  const first = readCashew(cashew, NOW);
  first.recurring.push({ name: "Rent", income: false, amount: 300, frequency: "monthly", nextDay: toDay("2026-11-20") });
  first.limits.push({ name: "Movies", amount: 4000 });
  const parts = { transactions: true, goals: true, recurring: true, limits: true };
  importCashew(db, first, { ...ALL, buckets: { Groceries: "Fun Bucket" } }, NOW);
  rememberImport(db, first, parts, file(1), NOW);
  setAuto(db, true);
  const was = groceries(db)[0].amount;

  // A new entry arrives; the chosen type stays; what was deleted here does not come back.
  deleteRule(db, loadRules(db)[0].id);
  deleteAllowance(db, "Movies");
  buy("new1", 700, new Date(2026, 9, 29, 12));
  const second = { ...readCashew(cashew, NOW), recurring: first.recurring, limits: first.limits };
  assert.equal(updateFromCashew(db, second, file(2), NOW).transactions, 1);
  assert.deepEqual(groceries(db).map((e) => [e.bucket, e.amount]), [["Fun Bucket", was + 700]]);
  assert.equal(loadRules(db).length, 0);
  assert.equal(lastExport(db)?.name, "cashew-2.sql");
  assert.deepEqual(changedMonths(db), []);

  // Something typed here keeps this month as it is, until Cashew is chosen again.
  addEntries(db, [lunch], RATES);
  buy("new2", 50, new Date(2026, 9, 29, 13));
  updateFromCashew(db, readCashew(cashew, NOW), file(3), NOW);
  assert.equal(groceries(db)[0].amount, was + 700);
  assert.deepEqual(changedMonths(db), [month(db).name]);
  updateFromCashew(db, readCashew(cashew, NOW), file(3), NOW, changedMonths(db));
  assert.equal(groceries(db)[0].amount, was + 750);
  assert.equal(month(db).expenses.some((e) => e.category === "Food"), false);
  assert.deepEqual(changedMonths(db), []);
  assert.equal(listEntries(db, { limit: 999 }).items.filter((e) => e.name === "Lunch").length, 0);

  // A month that starts by itself is filled by the next export, even with bills on the list.
  addRule(db, { kind: "expense", name: "Rent", bucket: "Fundamentals", amount: 300, frequency: "monthly", due_day: 1, due_month: 0 }, NOW);
  const later = new Date(2026, 10, 25, 12);
  ensureMonths(db, later);
  buy("new3", 90, new Date(2026, 10, 24, 12));
  updateFromCashew(db, readCashew(cashew, later), file(4), later);
  assert.deepEqual(groceries(db, later).map((e) => e.amount), [90]);
  assert.equal(pickCurrentMonth(loadMonths(db, later))!.expenses.some((e) => e.category === "Rent"), false);
});

test("an almost empty Cashew export never replaces years of entries by itself", () => {
  const db = freshDb();
  const data = readCashew(cashewFile(), NOW);
  importCashew(db, data, ALL, NOW);
  rememberImport(db, data, { transactions: true, goals: true, recurring: true, limits: true }, null, NOW);
  assert.throws(() => updateFromCashew(db, { ...data, transactions: data.transactions.slice(0, 2) }, { name: "cashew-1.sql", modified: 1 }, NOW), /far fewer/);
  assert.equal(listEntries(db, { limit: 999 }).total, data.transactions.length);
});

test("a file that is not from Cashew is refused in plain words", () => {
  assert.throws(() => readCashew(nodeDb(), NOW), /not a Cashew backup/);
});

test("a backup restores to the same data and forecast", () => {
  const db = freshDb();
  ensureMonths(db, NOW);
  importCashew(db, readCashew(cashewFile(), NOW), ALL, NOW);
  addEntries(db, [lunch], RATES);
  const text = JSON.stringify(exportBackup(db, NOW));
  const other = ready();
  assert.equal(restoreBackup(other, parseBackup(text), NOW).skipped, 0);
  assert.deepEqual(totals(other), totals(db));
  assert.equal(getWorkspace(other, NOW).prediction.predicted_total_expense, getWorkspace(db, NOW).prediction.predicted_total_expense);
  // A later import still knows which months and entries came from Cashew.
  const again = importCashew(other, readCashew(cashewFile(), NOW), ALL, NOW);
  assert.deepEqual([again.transactions, again.months_kept], [0, 1]);
  assert.throws(() => parseBackup("{}"), UserError);
  assert.throws(() => parseBackup("not json"), UserError);
});

test("a savings entry can be changed after some of its money was used", () => {
  const db = ready();
  saveGoal(db, { name: "Laptop", target_amount: 0, collected_total: 0, target_date: "", remarks: "", type: "Need" }, NOW);
  const [id] = addEntries(db, [{ ...lunch, category: "Laptop", name: "", bucket: "Future You", amount: 500 }], RATES);
  addEntries(db, [{ ...lunch, amount: 400, goal: "Laptop" }], RATES);
  const now = () => { const [g] = listGoals(db, NOW); return [g.collected_total, g.places.map((p) => [p.account, p.amount]), account(db, "Bank")]; };
  const change = (patch: Partial<EntryInput>) => updateEntry(db, id, { ...getEntry(db, id)!, ...patch }, RATES);
  assert.deepEqual(now(), [100, [["Bank", 100]], 500]);
  change({ note: "from salary" });
  assert.deepEqual(now(), [100, [["Bank", 100]], 500]);
  change({ amount: 450 });
  assert.deepEqual(now(), [50, [["Bank", 50]], 550]);
  assert.throws(() => change({ amount: 300 }), /NPR 100.* is missing/);
  assert.throws(() => deleteEntry(db, id, RATES), UserError);
  assert.deepEqual(now(), [50, [["Bank", 50]], 550]);
});

test("an entry whose goal or account is gone can still be renamed", () => {
  const db = ready();
  saveGoal(db, { name: "Laptop", target_amount: 0, collected_total: 300, target_date: "", remarks: "", type: "Need" }, NOW);
  const [a, b] = addEntries(db, [{ ...lunch, amount: 100, goal: "Laptop" }, { ...lunch, account: "Cash" }], RATES);
  deleteGoal(db, "Laptop");
  removeAccount(db, "Cash", NOW);
  for (const id of [a, b]) {
    updateEntry(db, id, { ...getEntry(db, id)!, name: "Dinner" }, RATES);
    assert.equal(getEntry(db, id)?.name, "Dinner");
  }
  updateEntry(db, a, { ...getEntry(db, a)!, goal: "", amount: 120 }, RATES);
  assert.equal(account(db, "Bank"), 880);
});

test("a repeating entry without an exchange rate waits, and never stops the app from starting", () => {
  const db = ready();
  db.run("INSERT INTO rates VALUES ('USD', 140)");
  addAccount(db, { account: "Dollar", amount: 100, currency: "USD", savings: false, inStart: true }, NOW);
  addRepeating(db, { ...lunch, category: "Fun", name: "Netflix", account: "Dollar", date: "2026-10-28" }, "weekly", { USD: 140 });
  addRepeating(db, { ...lunch, category: "Fun", name: "Paper", date: "2026-10-28" }, "weekly", RATES);
  db.run("DELETE FROM rates");
  const later = new Date(2026, 10, 5, 12);
  const count = (name: string) => listEntries(db, { search: name, limit: 99 }).total;
  addDue(db, later);
  assert.deepEqual([count("Netflix"), count("Paper")], [1, 2]);
  assert.match(getSetting(db, "due-problem"), /^Netflix is due/);
  db.run("INSERT INTO rates VALUES ('USD', 140)");
  addDue(db, later);
  assert.deepEqual([count("Netflix"), count("Paper"), getSetting(db, "due-problem")], [2, 2, ""]);
});

test("a failed part inside a larger change undoes only itself, a failed whole undoes all", () => {
  const db = ready();
  const names = () => db.all<{ name: string }>("SELECT name FROM goals ORDER BY name").map((g) => g.name);
  const add = (name: string) => db.run("INSERT INTO goals (name) VALUES (?)", name);
  db.tx(() => {
    add("A");
    assert.throws(() => db.tx(() => { add("B"); throw new Error("no"); }));
    add("C");
  });
  assert.deepEqual(names(), ["A", "C"]);
  assert.throws(() => db.tx(() => { db.tx(() => add("D")); throw new Error("no"); }));
  assert.deepEqual(names(), ["A", "C"]);
});

test("a backup keeps carried over limits, old debts and the Cashew choices", () => {
  const db = ready();
  saveAllowance(db, { category: "Food", amount: 1000, rollover: true }, NOW);
  saveDebt(db, { name: "Bike", balance: 900, apr: 0, min_payment: 0 }, NOW);
  const later = new Date(2026, 11, 20, 12);
  ensureMonths(db, later);
  saveDebt(db, { name: "Bike", balance: 700, apr: 0, min_payment: 0 }, later);
  rememberImport(db, readCashew(cashewFile(), NOW), { transactions: true, goals: false, recurring: true, limits: false }, null, NOW);
  const other = freshDb();
  restoreBackup(other, parseBackup(JSON.stringify(exportBackup(db, later))), later);
  assert.deepEqual(listAllowances(other, later), listAllowances(db, later));
  assert.equal(listAllowances(other, later)[0].carry_in, 2000);
  assert.deepEqual(netWorth(other, loadMonths(other, later), RATES), netWorth(db, loadMonths(db, later), RATES));
  assert.deepEqual(listDebts(other).map((d) => d.balance), [700]);
  assert.deepEqual([chosenParts(other)?.goals, chosenParts(other)?.recurring], [false, true]);
  // One made before these were in it still opens.
  const old = JSON.parse(JSON.stringify(exportBackup(db, later)));
  delete old.cashew;
  delete old.debts[0].history;
  delete old.allowances[0].created_on;
  assert.equal(restoreBackup(freshDb(), parseBackup(JSON.stringify(old)), later).skipped, 0);
});

test("a backup is asked for once a month, and only when there is something to lose", () => {
  const db = ready();
  assert.equal(backupDue(db, NOW), false);
  addEntries(db, Array.from({ length: 20 }, () => ({ ...lunch, amount: 1 })), RATES);
  assert.equal(backupDue(db, NOW), true);
  setSetting(db, "last-backup", "2026-10-29");
  assert.equal(backupDue(db, NOW), false);
  assert.equal(backupDue(db, new Date(2026, 10, 28, 12)), true);
  // Home warns on one day only, then a month later again.
  assert.equal(backupWarning(db, new Date(2026, 10, 28, 12)), true);
  setSetting(db, "backup-shown", "2026-11-28");
  assert.equal(backupWarning(db, new Date(2026, 10, 28, 20)), true);
  assert.equal(backupWarning(db, new Date(2026, 10, 29, 12)), false);
  assert.equal(backupWarning(db, new Date(2026, 11, 28, 12)), true);
});

test("what comes back settles the oldest loan of that person first", () => {
  const db = ready();
  const lent: EntryInput = { kind: "lent", category: "", name: "Asha", amount: 100, date: "2026-10-28", account: "Bank", to_account: "", bucket: "", note: "" };
  const [newer] = addEntries(db, [{ ...lent, name: "asha", amount: 50, date: "2026-10-29" }], RATES);
  const [older, other] = addEntries(db, [lent, { ...lent, kind: "borrowed", amount: 70 }], RATES);
  const open = () => [older, newer, other].map((id) => getEntry(db, id)!.still_open);
  const state = (id: number) => loanState(getEntry(db, id)!, String);
  assert.deepEqual(open(), [100, 50, 70]);
  const [back] = addEntries(db, [{ ...lent, amount: -120, date: "2026-10-30", account: "Cash" }], RATES);
  assert.deepEqual(open(), [0, 30, 70]);
  assert.deepEqual([older, newer, other, back].map(state), ["settled", "30 not back yet", "not paid back yet", ""]);
  // Blue in lists while open, grey once settled.
  assert.deepEqual([older, newer, other, back].map((id) => loanIsOpen(getEntry(db, id)!)), [false, true, true, false]);
  addEntries(db, [{ ...lent, amount: -30, date: "2026-10-30" }], RATES);
  assert.deepEqual(open(), [0, 0, 70]);
  assert.equal(account(db, "Cash"), 320);
  assert.deepEqual(listEntries(db, { kind: "expense", limit: 9 }).items, []);
});

test("the time orders a day, survives an edit without one, and is in the backup", () => {
  const db = ready();
  const [id] = addEntries(db, [{ ...lunch, name: "Dinner", time: "20:15" }, { ...lunch, time: "12:05" }], RATES);
  const names = (from: Db) => listEntries(from, { limit: 9 }).items.map((e) => `${e.time} ${e.name}`);
  assert.deepEqual(names(db), ["20:15 Dinner", "12:05 Lunch"]);
  const before = totals(db);
  updateEntry(db, id, { ...lunch, name: "Dinner", note: "with friends" }, RATES);
  assert.equal(getEntry(db, id)!.time, "20:15");
  assert.deepEqual(totals(db), before);
  assert.throws(() => updateEntry(db, id, { ...lunch, time: "25:00" }, RATES), UserError);
  const copy = freshDb();
  restoreBackup(copy, parseBackup(JSON.stringify(exportBackup(db, NOW))), NOW);
  assert.deepEqual(names(copy), names(db));
});

test("a title used before brings its last category, and a category is a title too", () => {
  const db = ready();
  addEntries(db, [
    { ...lunch, name: "Momo", date: "2026-10-28" },
    { ...lunch, name: "momo", category: "Fun", bucket: "Fun Bucket" },
    { ...lunch, kind: "income", name: "Momo", category: "Salary", bucket: "" },
    { ...lunch, kind: "lent", name: "Asha", category: "", bucket: "" },
  ], RATES);
  const used = listTitles(db);
  const spending = suggestionsFor("expense", used, [{ name: "Food", bucket: "Fundamentals" }]);
  assert.deepEqual(matchTitle(" MOMO ", spending), { title: "momo", category: "Fun", bucket: "Fun Bucket" });
  assert.equal(matchTitle("food", spending)?.category, "Food");
  assert.equal(matchTitle("mom", spending), undefined);
  assert.deepEqual(suggest("o", spending).map((s) => s.title), ["momo", "Food"]);
  assert.deepEqual(suggest("", spending), []);
  assert.equal(matchTitle("momo", suggestionsFor("income", used, []))?.category, "Salary");
  assert.deepEqual(suggestionsFor("borrowed", used, []).map((s) => s.title), ["Asha"]);
  assert.deepEqual(suggestionsFor("saving", used, []), []);
});

test("a new account can be left out of Home from the start", () => {
  const db = freshDb();
  ensureMonths(db, NOW);
  addAccount(db, { account: " Old  bank ", amount: 500, currency: "NPR", savings: false, inStart: true, hidden: true }, NOW);
  addAccount(db, { account: "Wallet", amount: 10, currency: "NPR", savings: false, inStart: true }, NOW);
  const hidden = db.all<{ account: string }>(`SELECT account FROM account_prefs WHERE hidden = 1`).map((r) => r.account);
  assert.deepEqual(hidden, [db.get<{ account: string }>(`SELECT account FROM month_accounts WHERE amount = 500`)!.account]);
});
