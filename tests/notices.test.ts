/** Everything here is made up. */
import assert from "node:assert/strict";
import test from "node:test";
import { localISO } from "../src/core/bs";
import { setAuto } from "../src/data/cashewSync";
import type { Db } from "../src/data/db";
import { addEntries, deleteEntry } from "../src/data/entries";
import { ensureMonths } from "../src/data/months";
import { newLimitNotice, planNotices, setGroup, setNotices } from "../src/data/notices";
import { addRule, saveAllowance } from "../src/data/recurring";
import { setSetting } from "../src/data/schema";
import { freshDb } from "./nodeDb";

const NOW = new Date(2026, 9, 30, 12); // 13 Kartik 2083
const food = (amount: number) => ({ kind: "expense" as const, category: "Food", name: "Lunch", amount, date: "2026-10-30", account: "", to_account: "", bucket: "Fundamentals", note: "" });
function ready(): Db {
  const db = freshDb();
  ensureMonths(db, NOW);
  return db;
}
const when = (db: Db, now = NOW) => planNotices(db, now).map((n) => `${localISO(n.at)} ${n.at.getHours()} ${n.title}: ${n.body}`);

test("nothing is planned until notifications are switched on", () => {
  const db = ready();
  addEntries(db, [food(10)], {});
  assert.deepEqual(planNotices(db, NOW), []);
  assert.equal(newLimitNotice(db, NOW), null);
});

test("bills are announced two days before and on the day, together when several are due", () => {
  const db = ready();
  const bill = { kind: "expense" as const, bucket: "Fundamentals", amount: 500, frequency: "monthly" as const, due_day: 20, due_month: 0 };
  addRule(db, { ...bill, name: "Rent" }, NOW);
  addRule(db, { ...bill, name: "Internet" }, NOW);
  addRule(db, { ...bill, name: "Milk", frequency: "weekly", due_day: 6 }, NOW);
  addRule(db, { ...bill, name: "Salary", kind: "income", bucket: "" }, NOW);
  setNotices(db, true, NOW);
  for (const g of ["quiet", "month", "backup"] as const) setGroup(db, g, false);
  const list = when(db);
  assert.ok(list.includes("2026-11-04 9 Due in 2 days: Internet and Rent"));
  assert.ok(list.includes("2026-11-06 9 Due today: Internet and Rent"));
  assert.ok(list.includes("2026-10-31 9 Due today: Milk"));
  assert.ok(!list.some((l) => l.includes("Salary") || /in 2 days: Milk/.test(l)));
  setGroup(db, "bills", false);
  assert.deepEqual(planNotices(db, NOW), []);
});

test("nothing added, the end of the month and a backup each have their time", () => {
  const db = ready();
  addEntries(db, [food(10)], {});
  setNotices(db, true, NOW);
  assert.deepEqual(when(db), [
    "2026-11-02 19 Nothing added for 3 days: Add what you spent while you still remember it.",
    "2026-11-06 19 Nothing added for 7 days: Add what you spent while you still remember it.",
    "2026-11-15 19 Kartik ends tomorrow: See what is left, and what next month will likely cost.",
    "2026-11-16 19 Kartik ends today: Add what is missing, so the next forecast is right.",
  ]);
  // A time already past is not planned.
  assert.equal(when(db, new Date(2026, 10, 2, 20)).filter((l) => l.includes("for 3 days")).length, 0);
  addEntries(db, Array.from({ length: 20 }, () => food(1)), {});
  assert.ok(when(db).some((l) => l.startsWith("2026-10-31 19 Time for a backup")));
  setSetting(db, "last-backup", "2026-10-20");
  assert.ok(when(db).some((l) => l.startsWith("2026-11-19 19 Time for a backup")));
  setAuto(db, true);
  assert.ok(!when(db).some((l) => l.includes("backup")));
});

test("a limit is said once at 80% and once at 100%, and never with an amount", () => {
  const db = ready();
  saveAllowance(db, { category: "Food", amount: 1000, rollover: false }, NOW);
  setNotices(db, true, NOW);
  addEntries(db, [food(700)], {});
  assert.equal(newLimitNotice(db, NOW), null);
  addEntries(db, [food(150)], {});
  assert.equal(newLimitNotice(db, NOW)?.body, "Almost used up: Food.");
  assert.equal(newLimitNotice(db, NOW), null);
  const [id] = addEntries(db, [food(200)], {});
  assert.equal(newLimitNotice(db, NOW)?.body, "Used up: Food.");
  deleteEntry(db, id, {}); // back to 85%: no news
  assert.equal(newLimitNotice(db, NOW), null);
  setNotices(db, false, NOW);
  addEntries(db, [food(900)], {});
  setNotices(db, true, NOW); // what is already reached is not news
  assert.equal(newLimitNotice(db, NOW), null);
});
