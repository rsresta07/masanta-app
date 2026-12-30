/** What accounts held each day, for the graph on Home. */
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { setCalendar, toDay, toISO } from "../src/core/bs";
import type { EntryInput } from "../src/core/types";
import { addAccount, updateAccount } from "../src/data/accounts";
import { addEntries } from "../src/data/entries";
import { saveGoal } from "../src/data/goals";
import { heldByDay } from "../src/data/history";
import { ensureMonths, loadMonths } from "../src/data/months";
import { getSetting, setSetting } from "../src/data/schema";
import { readGraph } from "../src/lib/graph";
import { freshDb } from "./nodeDb";

afterEach(() => setCalendar("nepali"));
const NOW = new Date("2026-12-30T12:00:00");
const rates = { NPR: 1, USD: 100 };
const entry = (e: Partial<EntryInput>): EntryInput => ({ kind: "expense", category: "Food", name: "", amount: 100, date: "2026-12-20", account: "Bank", to_account: "", bucket: "Fundamentals", note: "", goal: "", ...e });

function start() {
  const db = freshDb();
  setCalendar("english");
  db.run("INSERT INTO rates VALUES ('USD', 100)");
  ensureMonths(db, NOW);
  addAccount(db, { account: "Bank", amount: 1000, currency: "NPR", savings: false, inStart: true }, NOW);
  addAccount(db, { account: "Cash", amount: 500, currency: "NPR", savings: false, inStart: true }, NOW);
  return db;
}
const on = (db: ReturnType<typeof freshDb>, accounts: string[], ...days: string[]) => {
  const points = heldByDay(db, loadMonths(db, NOW), rates, accounts, toDay("2026-12-01"), NOW);
  return days.map((d) => points.find((p) => toISO(p.day) === d)?.amount);
};

test("the balance of a day is what the entries after it had not changed yet", () => {
  const db = start();
  addEntries(db, [
    entry({ amount: 200, date: "2026-12-10" }),
    entry({ kind: "income", category: "Salary", amount: 900, date: "2026-12-15", bucket: "" }),
    entry({ kind: "transfer", amount: 300, date: "2026-12-20", to_account: "Cash" }),
    entry({ kind: "lent", name: "Ram", amount: 50, date: "2026-12-25" }),
  ], rates);
  assert.deepEqual(on(db, ["Bank"], "2026-12-09", "2026-12-10", "2026-12-15", "2026-12-20", "2026-12-25", "2026-12-30"), [1000, 800, 1700, 1400, 1350, 1350]);
  // Money moved between two accounts changes nothing for both together.
  assert.deepEqual(on(db, ["Bank", "Cash"], "2026-12-15", "2026-12-20", "2026-12-30"), [2200, 2200, 2150]);
});

test("the last day is what Home shows, with goal money, corrections and entries dated ahead", () => {
  const db = start();
  saveGoal(db, { name: "Laptop", target_amount: 5000, collected_total: 0, target_date: "", remarks: "", type: "Need" }, NOW);
  addEntries(db, [
    entry({ category: "Laptop", bucket: "Future You", amount: 400, date: "2026-12-12" }),
    entry({ goal: "Laptop", amount: 150, date: "2026-12-18" }),
    entry({ amount: 70, date: "2026-12-31" }),
  ], rates);
  updateAccount(db, "Cash", { account: "Cash", amount: 800, savings: false, inStart: true }, NOW);
  // Putting money into a goal leaves it in the account; paying from the goal takes it out.
  assert.deepEqual(on(db, ["Bank"], "2026-12-11", "2026-12-12", "2026-12-18", "2026-12-30"), [1000, 1000, 850, 780]);
  assert.deepEqual(on(db, ["Cash"], "2026-12-05", "2026-12-30"), [800, 800]);
  const bank = loadMonths(db, NOW)[0].accounts.find((a) => a.account === "Bank")!;
  assert.equal(bank.amount + (bank.in_goals ?? 0), 780);
});

test("one foreign account keeps its currency; together it is NPR", () => {
  const db = start();
  addAccount(db, { account: "Dollars", amount: 20, currency: "USD", savings: false, inStart: true }, NOW);
  addEntries(db, [entry({ kind: "transfer", amount: 5, account: "Dollars", to_account: "Cash", date: "2026-12-20" })], rates);
  assert.deepEqual(on(db, ["Dollars"], "2026-12-19", "2026-12-30"), [20, 15]);
  assert.deepEqual(on(db, ["Dollars", "Cash"], "2026-12-19", "2026-12-30"), [2500, 2500]);
  assert.deepEqual(on(db, ["Nowhere"], "2026-12-30"), [undefined]);
});

test("the graph keeps an account that gets another name", () => {
  const db = start();
  setSetting(db, "graph", JSON.stringify({ kind: "bars", accounts: ["Bank", "Cash"] }));
  updateAccount(db, "Bank", { account: "LSL", amount: 1000, savings: false, inStart: true }, NOW);
  assert.deepEqual(readGraph(getSetting(db, "graph")), { kind: "bars", range: "30", since: "", accounts: ["LSL", "Cash"] });
  assert.equal(readGraph("nonsense").kind, "line");
});
