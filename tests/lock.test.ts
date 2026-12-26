import assert from "node:assert/strict";
import test from "node:test";
import { lockAfter, mustLock, wasAway } from "../src/lib/lock";

const LEFT = 1_000_000;

test("the app locks after the time that was chosen, one minute when nothing was", () => {
  assert.equal(lockAfter(""), 60);
  assert.equal(lockAfter("0"), 0);
  assert.equal(lockAfter("300"), 300);
  assert.equal(lockAfter("nonsense"), 60);
  assert.equal(mustLock(LEFT, LEFT + 59_000, 60), false);
  assert.equal(mustLock(LEFT, LEFT + 60_000, 60), true);
  assert.equal(mustLock(LEFT, LEFT + 2_000, 0), true);
});

test("closing the phone's PIN screen is not coming back, so it does not ask again and again", () => {
  assert.equal(wasAway(LEFT, LEFT + 200), false);
  assert.equal(mustLock(LEFT, LEFT + 200, 0), false);
});

test("a start always locks, and setting the clock back is no way in", () => {
  assert.equal(mustLock(0, Date.now(), 300), true);
  assert.equal(mustLock(LEFT, LEFT - 5_000, 300), true);
});
