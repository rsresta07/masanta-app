/** Custom rules: every so many days, weeks, months or years. */
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { bsMonth, setCalendar, toDay, toISO, type Calendar } from "../src/core/bs";
import type { EntryInput, RepeatUnit } from "../src/core/types";
import { exportBackup, parseBackup, restoreBackup } from "../src/data/backup";
import { changeCalendar } from "../src/data/calendar";
import { listEntries } from "../src/data/entries";
import { ensureMonths } from "../src/data/months";
import { checkRule, dueDays, loadRules, monthlyCost, nextDue, postingAmount } from "../src/data/recurring";
import { addDue, addRepeating } from "../src/data/repeats";
import { repeatLabel } from "../src/lib/repeat";
import { freshDb } from "./nodeDb";

afterEach(() => setCalendar("nepali"));
const at = (iso: string) => new Date(`${iso}T12:00:00`);
const rule = (every: number, unit: RepeatUnit, starts_on: string) =>
  checkRule({ kind: "expense", name: "Gym", bucket: "Fundamentals", amount: 100, frequency: "custom", due_day: 1, due_month: 1, every, unit, starts_on });

// The same cases as TestCustomRule in masanta-api, cmd/features_test.go.
test("a custom rule is due every so often from its first day", () => {
  const cases: [number, RepeatUnit, string, Calendar, string, string, string][] = [
    [2, "week", "2026-12-05", "nepali", "2026-12-06", "2027-01-05", "2026-12-19 2027-01-02"],
    [45, "day", "2026-12-05", "nepali", "2026-12-01", "2027-03-31", "2026-12-05 2027-01-19 2027-03-05"],
    [1, "month", "2026-10-31", "english", "2026-11-01", "2027-03-31", "2026-11-30 2026-12-31 2027-01-31 2027-02-28 2027-03-31"],
    [2, "month", "2026-12-16", "nepali", "2026-12-16", "2027-05-01", "2026-12-16 2027-02-13 2027-04-14"],
    [2, "year", "2026-12-31", "english", "2027-01-01", "2031-01-01", "2028-12-31 2030-12-31"],
  ];
  for (const [every, unit, first, cal, from, to, want] of cases) {
    setCalendar(cal);
    assert.equal(dueDays(rule(every, unit, first), toDay(from), toDay(to)).map(toISO).join(" "), want);
  }
  setCalendar("english");
  const w = rule(2, "week", "2026-12-05");
  assert.deepEqual([postingAmount(w, bsMonth(2026, 11)), postingAmount(w, bsMonth(2026, 10))], [200, 0]);
  assert.equal(nextDue(w, at("2026-12-06")), "2026-12-19");
  assert.equal(nextDue(rule(10, "year", "2020-01-01"), at("2020-01-02")), "2030-01-01");
  assert.equal(monthlyCost(rule(2, "month", "2026-12-05")), 50);
  assert.deepEqual([repeatLabel(w), repeatLabel(rule(1, "day", "2026-12-05")), repeatLabel({ frequency: "monthly" })], ["Every 2 weeks", "Every day", "Monthly"]);
  for (const [every, unit, first] of [[0, "day", "2026-12-05"], [1.5, "week", "2026-12-05"], [366, "day", "2026-12-05"], [2, "week", ""], [2, "hour", "2026-12-05"]] as [number, RepeatUnit, string][]) {
    assert.throws(() => rule(every, unit, first));
  }
});

test("a custom entry is added on its days, and survives a backup and another calendar", () => {
  const db = freshDb();
  ensureMonths(db, at("2026-12-05"));
  const gym: EntryInput = { kind: "expense", category: "Health", name: "Gym", amount: 100, date: "2026-12-05", account: "", to_account: "", bucket: "Fundamentals", note: "" };
  addRepeating(db, gym, "custom", {}, { every: 10, unit: "day" });
  assert.throws(() => addRepeating(db, { ...gym, name: "Pool" }, "custom", {}, { every: 0, unit: "day" }), /whole number/);
  const now = at("2026-12-30");
  ensureMonths(db, now);
  addDue(db, now);
  addDue(db, now);
  const dates = () => listEntries(db, { limit: 9 }).items.map((e) => e.date);
  assert.deepEqual(dates(), ["2026-12-25", "2026-12-15", "2026-12-05"]);

  const copy = freshDb();
  restoreBackup(copy, parseBackup(JSON.stringify(exportBackup(db, now))), now);
  const tidy = (r: object) => ({ ...r, id: 0 });
  assert.deepEqual(loadRules(copy).map(tidy), loadRules(db).map(tidy));

  changeCalendar(db, "english", now);
  assert.equal(nextDue(loadRules(db)[0], now), "2027-01-04");
});
