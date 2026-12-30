import assert from "node:assert/strict";
import test from "node:test";
import { ensureMonths } from "../src/data/months";
import { getSetting, migrate } from "../src/data/schema";
import { freshDb } from "./nodeDb";

/** As a phone that still has to run the step that brought the questions. */
function beforeWelcome(used: boolean) {
  const db = freshDb();
  if (used) ensureMonths(db, new Date(2026, 11, 27));
  db.exec("ALTER TABLE entries DROP COLUMN time; ALTER TABLE recurring DROP COLUMN every; ALTER TABLE recurring DROP COLUMN unit; ALTER TABLE recurring DROP COLUMN starts_on; PRAGMA user_version = 8");
  return db;
}

test("a new phone is asked the questions of the first start", () => {
  const db = freshDb();
  ensureMonths(db, new Date(2026, 11, 27));
  migrate(db); // the next start
  assert.equal(getSetting(db, "welcome"), "");
});

test("a phone that was in use already is not asked after an update", () => {
  const db = beforeWelcome(true);
  migrate(db);
  assert.equal(getSetting(db, "welcome"), "done");
});
