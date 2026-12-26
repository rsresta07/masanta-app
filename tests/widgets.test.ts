/** Everything here is made up. Never put a real QR code or its text in this folder. */
import assert from "node:assert/strict";
import test from "node:test";
import { addAccount, removeAccount, updateAccount } from "../src/data/accounts";
import { exportBackup, parseBackup, restoreBackup } from "../src/data/backup";
import { addEntries } from "../src/data/entries";
import { saveGoal } from "../src/data/goals";
import { ensureMonths, loadMonths, updateMonth } from "../src/data/months";
import { getQr, listQrs, saveQr, setQrInWidget } from "../src/data/qrs";
import { setSetting } from "../src/data/schema";
import { widgetData } from "../src/data/widgets";
import { isOneTime, qrPath, qrSize } from "../src/lib/qr";
import { setAmountsHidden } from "../src/lib/privacy";
import { freshDb } from "./nodeDb";

const NOW = new Date(2026, 9, 30, 12);
const DOTS = "10".repeat(220) + "1"; // 21 by 21, no real code

function ready() {
  const db = freshDb();
  ensureMonths(db, NOW);
  const m = loadMonths(db, NOW).find((x) => x.is_current)!;
  updateMonth(db, m.id, { ...m, starting_balance: 1000, accounts: [{ account: "Bank", amount: 1000, currency: "NPR" }] });
  return db;
}

test("a QR code is recognised by its size, and drawn with an empty border", () => {
  assert.equal(qrSize(DOTS), 21);
  assert.equal(qrSize(DOTS + "1"), 0);
  assert.equal(qrSize("1".repeat(400)), 0); // 20 by 20 does not exist
  assert.equal(qrSize(DOTS.replace("0", "x")), 0);
  assert.match(qrPath("111" + "0".repeat(438)), /^M4 4h3v1h-3z$/);
});

test("a QR for one payment is told from one that can be used again", () => {
  assert.equal(isOneTime("00020101021226"), true);
  assert.equal(isOneTime("00020101021126"), false);
  assert.equal(isOneTime("000201260412340102" + "12"), true); // the tag comes later
  assert.equal(isOneTime('{"id":"0102126"}'), false);
  assert.equal(isOneTime("000201xxxx"), false);
});

test("a QR follows its account, and goes when the account goes", () => {
  const db = ready();
  addAccount(db, { account: "Wallet", amount: 0, currency: "NPR", savings: false, inStart: true }, NOW);
  assert.throws(() => saveQr(db, "Wallet", "0101"), /not a QR/);
  saveQr(db, "Wallet", DOTS);
  setQrInWidget(db, "wallet", true);
  updateAccount(db, "Wallet", { account: "My wallet", amount: 0, savings: false, inStart: true }, NOW);
  assert.deepEqual(listQrs(db), [{ account: "My wallet", dots: DOTS, widget: true }]);
  saveQr(db, "My wallet", DOTS.replace("10", "11")); // another picture keeps the choice
  assert.equal(getQr(db, "MY WALLET")?.widget, true);

  const doc = parseBackup(JSON.stringify(exportBackup(db, NOW)));
  const other = ready();
  restoreBackup(other, { ...doc, account_qrs: [...doc.account_qrs!, { account: "Bad", dots: "01", widget: true }] }, NOW);
  assert.deepEqual(listQrs(other), listQrs(db));

  removeAccount(db, "My wallet", NOW);
  assert.deepEqual(listQrs(db), []);
});

test("widgets show no amount until it is switched on", () => {
  const db = ready();
  saveGoal(db, { name: "Laptop", target_amount: 4000, collected_total: 1000, target_date: "", remarks: "", type: "Need" }, NOW);
  saveGoal(db, { name: "Trip", target_amount: 0, collected_total: 777, target_date: "", remarks: "", type: "Want" }, NOW);
  addEntries(db, [{ kind: "expense", category: "Food", name: "", amount: 250, date: "2026-10-30", account: "Bank", to_account: "", bucket: "Fundamentals", note: "" }], {});
  saveQr(db, "Bank", DOTS);

  const quiet = widgetData(db, NOW);
  assert.doesNotMatch(JSON.stringify(quiet), /NPR|250|750|777/);
  assert.equal(quiet.month!.hero, "25%");
  assert.equal(quiet.month!.percent, 25);
  assert.deepEqual([quiet.goal!.title, quiet.goal!.hero], ["Laptop", "25%"]);
  assert.deepEqual(quiet.qrs, []); // not chosen for the widget

  setSetting(db, "widget-amounts", "1");
  setSetting(db, "widget-goal", "Trip");
  setQrInWidget(db, "Bank", true);
  const open = widgetData(db, NOW);
  assert.deepEqual([open.month!.hero, open.month!.label, open.month!.note], ["NPR 750", "left", "NPR 250 spent"]);
  assert.equal(open.goal!.hero, "NPR 777");
  assert.deepEqual(open.qrs, [{ name: "Bank", dots: DOTS }]);

  setAmountsHidden(true); // the eye in the app hides them here too
  assert.doesNotMatch(JSON.stringify(widgetData(db, NOW)), /NPR/);
  setAmountsHidden(false);
});
