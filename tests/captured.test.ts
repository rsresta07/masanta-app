/** Everything here is made up. Never put a real message in this folder. */
import assert from "node:assert/strict";
import test from "node:test";
import { pickCurrentMonth } from "../src/core/types";
import { exportBackup, parseBackup, restoreBackup } from "../src/data/backup";
import { updateAccount } from "../src/data/accounts";
import { addAsMove, addChecked, addSource, asEntry, captureSources, dismiss, forgetCaptured, isClear, setSpendingSource, spendingSource, storePayments, toCheck, undoDismiss, waitForBills, whatWasSeen } from "../src/data/captured";
import { isAutoOn } from "../src/data/cashewSync";
import type { Db } from "../src/data/db";
import { addEntries, listEntries } from "../src/data/entries";
import { ensureMonths, loadMonths, updateMonth } from "../src/data/months";
import { addRule, deleteRule, loadRules } from "../src/data/recurring";
import { addDue, addRepeating } from "../src/data/repeats";
import { getSetting, setSetting } from "../src/data/schema";
import { freshDb } from "./nodeDb";

const NOW = new Date(2026, 9, 30, 12); // 13 Kartik 2083, which ends on 16 November
const at = (month: number, day: number, hour = 13, minute = 0) => new Date(2026, month - 1, day, hour, minute);
const bill = { kind: "expense" as const, bucket: "Fundamentals", amount: 500, frequency: "monthly" as const, due_day: 20, due_month: 0 };

function ready(): Db {
  const db = freshDb();
  ensureMonths(db, NOW);
  const m = pickCurrentMonth(loadMonths(db, NOW))!;
  updateMonth(db, m.id, { ...m, accounts: ["Bank", "Wallet"].map((account) => ({ account, amount: 5000, currency: "NPR" })) });
  setSpendingSource(db, "capture", NOW);
  addSource(db, { app: "sms", label: "Messages", sender: "MY_BANK", account: "Bank" });
  addSource(db, { app: "wallet", label: "Wallet app", sender: "", account: "Wallet" });
  return db;
}
let n = 0;
const bank = (text: string, when: Date) => ({ key: `k${n++}`, app: "sms", sender: "my_bank", text, postedAt: when.getTime() });
const wallet = (text: string, when: Date) => ({ ...bank(text, when), app: "wallet", sender: "Payment" });
/** What happens when the app is opened. */
const open = (db: Db, now: Date) => { ensureMonths(db, now); addDue(db, now); waitForBills(db, now); };
const spent = (db: Db, now: Date) => pickCurrentMonth(loadMonths(db, now))!.expenses.reduce((s, e) => s + e.amount, 0);
const balance = (db: Db, name: string, now = NOW) => pickCurrentMonth(loadMonths(db, now))!.accounts.find((a) => a.account === name)?.amount;

test("a payment is stored once, only from a chosen source and only after switching on", () => {
  const db = ready();
  const p = bank("Rs. 300 paid to Himal Mart", at(10, 30));
  assert.equal(storePayments(db, [p, p], at(10, 30)), 1);
  assert.equal(storePayments(db, [p], at(10, 30)), 0);
  const no = [bank("Rs. 300 paid to A", at(10, 29)), { ...p, key: "x1", sender: "Mum" }, { ...p, key: "x2", app: "other" }, { ...p, key: "x3", text: "Your OTP is 1234 for Rs. 300 paid" }];
  assert.equal(storePayments(db, no, at(10, 30)), 0);
  assert.equal(spent(db, NOW), 0); // nothing counts before it is checked
});

test("a sender is found however it is written, and invisible marks do not matter", () => {
  const db = ready();
  const from = (sender: string) => ({ ...bank("Rs. 300 paid to Himal Mart", at(10, 30)), sender });
  for (const s of ["MY_BANK", "My Bank", "my-bank ", "\u2068MY_BANK\u2069"]) assert.equal(storePayments(db, [from(s)], at(10, 30)), 1, s);
  for (const s of ["MY_BANK2", "BANK", "", "__"]) assert.equal(storePayments(db, [from(s)], at(10, 30)), 0, s);
  assert.throws(() => addSource(db, { app: "sms", label: "Messages", sender: "my bank", account: "" }), /already on the list/);
});

test("checking the notifications says why nothing came", () => {
  const list = [{ app: "sms", label: "Messages", sender: "MY_BANK", account: "" }];
  const say = (...seen: [string, string][]) => whatWasSeen(list, { running: true, seen: seen.map(([sender, why]) => ({ app: "sms", sender, why })) });
  assert.match(whatWasSeen(list, { running: false, seen: [] }), /asked to start again/);
  assert.match(say(), /no notification from MY_BANK/);
  assert.match(say(["OTHER", "sender"]), /from OTHER\. None/);
  assert.match(say(["MY_BANK", "early"], ["OTHER", "sender"]), /1 from before you switched this on/);
  assert.match(say(["MY_BANK", "kept"], ["MY_BANK", "amount"]), /1 with an amount.*1 without an amount/);
});

test("adding a payment counts it once, erases its message and remembers the category", () => {
  const db = ready();
  storePayments(db, [bank("Rs. 300 paid to Himal Mart", at(10, 30))], at(10, 30));
  const [t] = toCheck(db);
  assert.deepEqual([t.amount, t.name, t.account, t.date, isClear(t)], [300, "Himal Mart", "Bank", "2026-10-30", false]);
  addChecked(db, t, [{ ...asEntry(t), category: "Food", bucket: "Fundamentals" }], {});
  assert.deepEqual([spent(db, NOW), balance(db, "Bank"), toCheck(db).length], [300, 4700, 0]);
  assert.equal(db.get<{ text: string }>("SELECT text FROM captured")?.text, "");
  assert.throws(() => addChecked(db, t, [{ ...asEntry(t), category: "Food", bucket: "Fundamentals" }], {}), /already dealt with/);
  assert.equal(spent(db, NOW), 300);
  storePayments(db, [bank("Rs. 80 paid to Himal Mart", at(11, 2))], at(11, 2));
  const [next] = toCheck(db);
  assert.deepEqual([next.category, next.bucket, isClear(next)], ["Food", "Fundamentals", true]);
});

test("a dismissed payment can be brought back", () => {
  const db = ready();
  storePayments(db, [bank("Rs. 300 paid to Himal Mart", at(10, 30))], at(10, 30));
  const [t] = toCheck(db);
  dismiss(db, t);
  assert.equal(toCheck(db).length, 0);
  undoDismiss(db, t);
  assert.equal(toCheck(db)[0].text, t.text);
});

test("the same amount from two apps is pointed out, and can become one transfer", () => {
  const db = ready();
  storePayments(db, [bank("Your a/c is debited by NPR 1,000", at(10, 30, 13, 0)), wallet("Rs. 1000 loaded to your wallet", at(10, 30, 13, 2))], at(10, 30));
  const list = toCheck(db);
  assert.equal(list.length, 2);
  assert.ok(list.every((t) => !isClear(t)));
  assert.deepEqual(list[0].twin?.move, { from: "Bank", to: "Wallet" });
  addAsMove(db, list[0], {});
  assert.deepEqual([toCheck(db).length, balance(db, "Bank"), balance(db, "Wallet"), spent(db, NOW)], [0, 4000, 6000, 0]);
});

test("an entry typed by hand is pointed out", () => {
  const db = ready();
  addEntries(db, [{ kind: "expense", category: "Food", name: "Lunch", amount: 300, date: "2026-10-30", account: "", to_account: "", bucket: "Fundamentals", note: "" }], {});
  storePayments(db, [bank("Rs. 300 paid to Himal Mart", at(10, 30))], at(10, 30));
  assert.equal(toCheck(db)[0].typed, "Lunch");
});

test("bills in this month are not asked for again; from the next month they wait and are paid once", () => {
  const db = freshDb();
  ensureMonths(db, NOW);
  addRule(db, { ...bill, name: "Rent" }, NOW); // counted in Kartik already
  assert.equal(spent(db, NOW), 500);
  setSpendingSource(db, "capture", NOW);
  addSource(db, { app: "sms", label: "Messages", sender: "MY_BANK", account: "" });
  open(db, at(11, 10));
  assert.equal(toCheck(db).length, 0);
  const later = at(12, 7); // 20 Mangsir is 6 December
  open(db, later);
  open(db, later);
  assert.deepEqual([toCheck(db).map((t) => [t.name, t.due]), spent(db, later)], [[["Rent", true]], 0]);
  storePayments(db, [bank("NPR 500 sent to Landlord", at(12, 5))], later);
  const list = toCheck(db);
  assert.deepEqual(list.map((t) => [t.name, t.bill, t.category, t.ids.length]), [["Rent", "Rent", "Rent", 2]]);
  addChecked(db, list[0], [asEntry(list[0])], {});
  assert.deepEqual([toCheck(db).length, spent(db, later)], [0, 500]);
});

test("a repeating entry waits instead of being added, and goes with its rule", () => {
  const db = ready();
  addRepeating(db, { kind: "expense", category: "Fun", name: "Films", amount: 50, date: "2026-10-30", account: "Bank", to_account: "", bucket: "Fun Bucket", note: "" }, "weekly", {});
  open(db, at(11, 13));
  open(db, at(11, 13));
  assert.deepEqual(toCheck(db).map((t) => t.date), ["2026-11-13", "2026-11-06"]);
  assert.equal(listEntries(db, { search: "Films", limit: 9 }).total, 1);
  deleteRule(db, loadRules(db)[0].id);
  assert.equal(toCheck(db).length, 0);
});

test("only one source is on, and going back to typing still asks for the rest of this month's bills", () => {
  const db = ready();
  addRule(db, { ...bill, name: "Rent" }, NOW);
  assert.equal(spent(db, NOW), 0); // it will wait, not count twice
  open(db, at(11, 17)); // Mangsir begins
  setSpendingSource(db, "self", at(11, 18));
  const later = at(12, 7);
  open(db, later);
  assert.deepEqual([toCheck(db).map((t) => t.name), spent(db, later)], [["Rent"], 0]);
  const poush = at(12, 20); // a month that began without capture has its bills at once
  open(db, poush);
  assert.deepEqual([toCheck(db).length, spent(db, poush)], [1, 500]);
  setSpendingSource(db, "cashew", poush);
  assert.deepEqual([spendingSource(db), isAutoOn(db)], ["cashew", true]);
  setSpendingSource(db, "capture", poush);
  assert.deepEqual([spendingSource(db), isAutoOn(db)], ["capture", false]);
});

test("payments stay out of the backup, survive restoring one, and go when all is erased", () => {
  const db = ready();
  addRule(db, { ...bill, name: "Rent" }, NOW);
  const later = at(12, 7);
  open(db, later);
  storePayments(db, [bank("Rs. 300 paid to Secret Shop", later)], later);
  const file = JSON.stringify(exportBackup(db, later));
  assert.ok(!file.includes("Secret Shop") && !file.includes("MY_BANK"));
  restoreBackup(db, parseBackup(file), later);
  open(db, later);
  assert.equal(toCheck(db).length, 2);
  forgetCaptured(db);
  assert.deepEqual([toCheck(db).length, spendingSource(db)], [0, "self"]);
});

test("renaming an account reaches its sender, the payments that wait and the entry form", () => {
  const db = ready();
  storePayments(db, [bank("Rs. 300 paid to Himal Mart", at(10, 30))], at(10, 30));
  setSetting(db, "last-account", "Bank");
  updateAccount(db, "Bank", { account: "Salary bank", amount: 5000, savings: false, inStart: true }, NOW);
  assert.deepEqual(captureSources(db).map((s) => s.account), ["Salary bank", "Wallet"]);
  assert.equal(getSetting(db, "last-account"), "Salary bank");
  const [t] = toCheck(db);
  assert.equal(t.account, "Salary bank");
  addChecked(db, t, [{ ...asEntry(t), category: "Food", bucket: "Fundamentals" }], {});
  assert.equal(balance(db, "Salary bank"), 4700);
  storePayments(db, [bank("Rs. 80 paid to Himal Mart", at(10, 31))], at(10, 31));
  assert.equal(toCheck(db)[0].account, "Salary bank", "later payments too");
});
