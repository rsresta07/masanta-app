/**
 * Payments to check: what was read from notifications, and bills that are due while that is on. Nothing here
 * counts until the person adds it. Reading the notifications themselves is `src/capture.ts`.
 */
import { localDay, localISO, monthOfDay, monthRange, toDay, toISO } from "../core/bs";
import { readPayment } from "../core/payment";
import type { EntryInput, RecurringItem } from "../core/types";
import type { Rates } from "../lib/currency";
import { clockOf } from "../lib/format";
import { UserError, type Db } from "./db";
import { addEntries } from "./entries";
import { dueDays, dueKey, loadRules } from "./recurring";
import { getSetting, isCaptureOn, setSetting } from "./schema";

/** Where payments are read from: an app, or one sender in an app for messages. */
export interface CaptureSource {
  app: string;
  /** The app's name, as the phone shows it. */
  label: string;
  /** "" for an app that only writes about payments. */
  sender: string;
  account: string;
}
/** A notification as the phone handed it over. */
export interface RawPayment {
  key: string;
  app: string;
  sender: string;
  text: string;
  postedAt: number;
}

export const captureSources = (db: Db) => JSON.parse(getSetting(db, "capture-sources") || "[]") as CaptureSource[];
export const setSources = (db: Db, list: CaptureSource[]) => setSetting(db, "capture-sources", JSON.stringify(list));
/** "LAXMI_ALERT" and "Laxmi Alert" are one sender. The same as `nameKey` in PaymentListener.kt. */
const nameKey = (s: string) => {
  const name = s.replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, "").trim().toLowerCase();
  return name.replace(/[^\p{L}\p{Nd}]/gu, "") || name;
};
const same = (a: string, b: string) => nameKey(a) === nameKey(b);
export const sourceOf = (list: CaptureSource[], p: { app: string; sender: string }) => list.find((s) => s.app === p.app && (!s.sender || same(s.sender, p.sender)));

export function addSource(db: Db, s: CaptureSource) {
  const list = captureSources(db);
  if (list.some((x) => x.app === s.app && same(x.sender, s.sender))) throw new UserError(`${s.sender || s.label} is already on the list.`);
  setSources(db, [...list, { ...s, sender: s.sender.trim() }]);
}
export const removeSource = (db: Db, s: CaptureSource) => setSources(db, captureSources(db).filter((x) => !(x.app === s.app && same(x.sender, s.sender))));
export const setSourceAccount = (db: Db, s: CaptureSource, account: string) => setSources(db, captureSources(db).map((x) => (x.app === s.app && same(x.sender, s.sender) ? { ...x, account } : x)));

/** An account got another name: its bank or wallet, and the payments still waiting, go with it. */
export function renameInCaptured(db: Db, old: string, name: string) {
  setSources(db, captureSources(db).map((s) => (s.account.toLowerCase() === old.toLowerCase() ? { ...s, account: name } : s)));
  db.run(`UPDATE captured SET account = ? WHERE account = ? COLLATE NOCASE`, name, old);
}

/** In words, what a look at the notifications found. `seen` holds only messages from the chosen apps. */
export function whatWasSeen(list: CaptureSource[], look: { running: boolean; seen: { app: string; sender: string; why: string }[] }): string {
  if (!look.running) return "Android had stopped reading notifications and was asked to start again. Wait a few seconds and check once more. If this stays, turn the access off and on in the phone's settings.";
  const mine = look.seen.filter((s) => s.why !== "sender");
  if (!mine.length) {
    const others = [...new Set(look.seen.map((s) => s.sender).filter(Boolean))].slice(0, 5);
    if (others.length) return `Your notifications now are from ${others.join(", ")}. None of them is a sender you chose.`;
    return `There is no notification from ${[...new Set(list.map((s) => s.sender || s.label))].join(" or ")} right now. Only what is still in your notifications can be read.`;
  }
  const n = (why: string) => mine.filter((s) => s.why === why).length;
  const parts = [
    n("kept") && `${n("kept")} with an amount. New ones about a payment are under Payments to check`,
    n("early") && `${n("early")} from before you switched this on, so left out`,
    n("code") && `${n("code")} with a login code, never read`,
    n("amount") && `${n("amount")} without an amount that can be read. Newer Android versions hide the text of messages they take for a login code`,
  ].filter(Boolean);
  return `Seen now: ${parts.join(". ")}.`;
}

const KEEP_DAYS = 90;

/** Stores what is about a payment, once each. Says how many were new. */
export function storePayments(db: Db, list: RawPayment[], now: Date): number {
  const since = Number(getSetting(db, "capture-since")) || 0;
  const sources = captureSources(db);
  let added = 0;
  db.tx(() => {
    for (const r of list) {
      // An earlier payment came in from Cashew, or was typed.
      const source = isCaptureOn(db) && r.postedAt >= since ? sourceOf(sources, r) : undefined;
      const p = source && readPayment(r.text);
      if (!p) continue;
      added += db.run(
        `INSERT OR IGNORE INTO captured (key, kind, app, sender, text, posted_at, amount, direction, name, account) VALUES (?, 'payment', ?, ?, ?, ?, ?, ?, ?, ?)`,
        r.key, r.app, r.sender, r.text.slice(0, 500), Math.round(r.postedAt), p.amount, p.direction, p.name, source.account,
      ).changes;
    }
    db.run(`DELETE FROM captured WHERE status <> 'waiting' AND posted_at < ?`, now.getTime() - KEEP_DAYS * 86_400_000);
  });
  return added;
}

// ---- bills ----

const noon = (day: number) => {
  const d = new Date(day * 86_400_000);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12).getTime();
};

/** Puts one due day of a rule on the list. Its key holds the name, so it stays the same after restoring a backup. */
export const waitDue = (db: Db, r: RecurringItem, day: number) =>
  db.run(
    `INSERT OR IGNORE INTO captured (key, kind, posted_at, amount, direction, name, category, bucket, account) VALUES (?, 'due', ?, ?, ?, ?, ?, ?, ?)`,
    dueKey(r) + toISO(day), noon(day), r.amount, r.kind === "income" ? "in" : "out", r.name, r.category || r.name, r.bucket, r.account ?? "",
  );

/**
 * Bills that came due since the last look. Repeating entries come from `addDue`. `bills-checked` is the last day
 * looked at; it starts at the end of a month whose bills were already added whole.
 */
export function waitForBills(db: Db, now: Date) {
  const today = localDay(now);
  const last = Number(getSetting(db, "bills-checked"));
  const until = isCaptureOn(db) ? today : Math.min(today, Number(getSetting(db, "bills-until")) || 0);
  if (!last || until <= last) return;
  db.tx(() => {
    for (const r of loadRules(db)) if (!r.last_day) for (const d of dueDays(r, last + 1, until)) waitDue(db, r, d);
    setSetting(db, "bills-checked", String(until));
  });
}

// ---- where spending comes from ----

export type SpendingSource = "self" | "cashew" | "capture";
export const spendingSource = (db: Db): SpendingSource => (isCaptureOn(db) ? "capture" : getSetting(db, "cashew-auto") === "1" ? "cashew" : "self");

/** Switches one source on and the other off, so that no payment is counted by both. */
export function setSpendingSource(db: Db, to: SpendingSource, now: Date) {
  const from = spendingSource(db);
  if (from === to) return;
  const today = localDay(now);
  const monthEnd = monthRange(monthOfDay(today))[1];
  db.tx(() => {
    if (from === "capture") waitForBills(db, now);
    setSetting(db, "cashew-auto", to === "cashew" ? "1" : "");
    setSetting(db, "capture", to === "capture" ? "1" : "");
    if (to === "capture") {
      setSetting(db, "capture-since", String(now.getTime()));
      // From "self" this month's bills are in it already, unless they were still to be checked. Cashew only knew what was paid.
      const pending = Number(getSetting(db, "bills-until")) >= today;
      setSetting(db, "bills-checked", String(from === "self" && !pending ? monthEnd : today));
      setSetting(db, "bills-until", "");
    } else if (from === "capture") {
      // The rest of this month's bills were never added; keep asking until it ends. Cashew brings its own.
      setSetting(db, "bills-until", to === "self" ? String(monthEnd) : "");
      if (to === "cashew") db.run(`DELETE FROM captured WHERE status = 'waiting' AND kind = 'due'`);
    }
  });
}

/** For starting over. */
export function forgetCaptured(db: Db) {
  db.run(`DELETE FROM captured`);
  db.run(`DELETE FROM settings WHERE key IN ('capture', 'capture-since', 'capture-sources', 'bills-checked', 'bills-until')`);
}

// ---- the list ----

interface Row {
  id: number;
  kind: "payment" | "due";
  app: string;
  sender: string;
  text: string;
  posted_at: number;
  amount: number | null;
  direction: "in" | "out" | "";
  name: string;
  category: string;
  bucket: string;
  account: string;
  status: string;
}
export interface ToCheck {
  id: number;
  /** Every row this item stands for: a payment, and the bill it paid. */
  ids: number[];
  due: boolean;
  /** Where it was read: "eSewa", or the sender. */
  from: string;
  text: string;
  amount: number | null;
  direction: "in" | "out" | "";
  name: string;
  date: string;
  /** When the payment came in; empty for a bill, which has only a day. */
  time: string;
  category: string;
  bucket: string;
  account: string;
  /** The bill this payment probably paid. */
  bill: string;
  /** Another payment of the same amount within minutes: perhaps the same one, seen by two apps. */
  twin: { ids: number[]; from: string; waiting: boolean; move: { from: string; to: string } | null } | null;
  /** An entry typed by hand with the same amount around that day. */
  typed: string;
}

const TWIN_MS = 10 * 60_000;
const BILL_DAYS = 3;
const dayOf = (r: Row) => localDay(new Date(r.posted_at));

export const countToCheck = (db: Db) => toCheck(db).length;

/** Newest first. */
export function toCheck(db: Db): ToCheck[] {
  const rows = db.all<Row>(`SELECT * FROM captured WHERE status = 'waiting' ORDER BY posted_at DESC, id DESC`);
  if (!rows.length) return [];
  const sources = captureSources(db);
  // Only apps for messages have a sender; elsewhere it is just the title of the notification.
  const from = (r: Row) => sourceOf(sources, r)?.sender || sources.find((s) => s.app === r.app)?.label || r.sender || r.app;
  const payments = rows.filter((r) => r.kind === "payment");
  const bills = rows.filter((r) => r.kind === "due");
  const paid = new Map<number, Row>(); // payment id to its bill
  for (const b of bills) {
    const best = payments
      .filter((p) => !paid.has(p.id) && p.amount === b.amount && p.direction === b.direction && Math.abs(dayOf(p) - dayOf(b)) <= BILL_DAYS)
      .sort((x, y) => Math.abs(dayOf(x) - dayOf(b)) - Math.abs(dayOf(y) - dayOf(b)))[0];
    if (best) paid.set(best.id, b);
  }
  const matched = new Set([...paid.values()].map((b) => b.id));
  return rows.filter((r) => !matched.has(r.id)).map((r) => {
    const bill = paid.get(r.id);
    const date = localISO(new Date(r.posted_at));
    const usual = r.kind === "payment" && !bill && r.name ? usualCategory(db, r) : null;
    const item: ToCheck = {
      id: r.id, ids: bill ? [r.id, bill.id] : [r.id], due: r.kind === "due", from: r.kind === "due" ? "" : from(r), text: r.text, amount: r.amount, direction: r.direction,
      name: bill?.name ?? r.name, date, time: r.kind === "due" ? "" : clockOf(new Date(r.posted_at)), category: bill?.category ?? usual?.category ?? r.category, bucket: bill?.bucket ?? usual?.bucket ?? r.bucket, account: r.account || bill?.account || "",
      bill: bill?.name ?? "", twin: null, typed: "",
    };
    if (r.amount === null) return item;
    if (r.kind === "payment") {
      const twin = db.get<Row>(
        `SELECT * FROM captured WHERE kind = 'payment' AND id <> ? AND amount = ? AND status <> 'dismissed' AND ABS(posted_at - ?) <= ${TWIN_MS} ORDER BY ABS(posted_at - ?) LIMIT 1`,
        r.id, r.amount, r.posted_at, r.posted_at,
      );
      if (twin) {
        const [out, into] = r.direction === "out" ? [r, twin] : [twin, r];
        const waiting = twin.status === "waiting";
        const move = waiting && out.direction === "out" && into.direction === "in" && out.account && into.account && !same(out.account, into.account) ? { from: out.account, to: into.account } : null;
        item.twin = { ids: [twin.id], from: from(twin), waiting, move };
      }
    }
    // Entries made from this list are its twins, not typed ones.
    item.typed = !item.twin && db.get<{ name: string }>(
      `SELECT name FROM entries WHERE linked = 1 AND ABS(amount) = ? AND date BETWEEN ? AND ? AND kind IN (${r.direction === "in" ? "'income', 'borrowed', 'lent'" : "'expense', 'lent', 'borrowed'"}) ORDER BY id DESC LIMIT 1`,
      r.amount, toISO(toDay(date) - 1), toISO(toDay(date) + 1),
    )?.name || "";
    return item;
  });
}

/** What an entry with this name was filed under last time. */
const usualCategory = (db: Db, r: Row) =>
  db.get<{ category: string; bucket: string }>(
    `SELECT category, bucket FROM entries WHERE LOWER(name) = LOWER(?) AND kind = ? AND category <> '' ORDER BY date DESC, id DESC LIMIT 1`,
    r.name, r.direction === "in" ? "income" : "expense",
  );

export const findToCheck = (db: Db, id: number) => toCheck(db).find((t) => t.id === id) ?? null;

/** Whether one tap is enough: everything an entry needs is known, and nothing looks odd. */
export const isClear = (t: ToCheck) => t.amount !== null && !!t.direction && !!t.category && (t.direction === "in" || !!t.bucket) && !t.twin && !t.typed;

/** The entry an item would become. */
export const asEntry = (t: ToCheck): EntryInput => ({
  kind: t.direction === "in" ? "income" : "expense", category: t.category, name: t.name, amount: t.amount ?? 0, date: t.date, time: t.time, account: t.account, to_account: "",
  bucket: t.direction === "in" ? "" : t.bucket, note: "",
});

/** Marks items as dealt with. The message itself is not kept any longer. */
function settle(db: Db, ids: number[], status: "added" | "dismissed") {
  for (const id of ids) if (!db.run(`UPDATE captured SET status = ?, text = '' WHERE id = ? AND status = 'waiting'`, status, id).changes) throw new UserError("This payment was already dealt with.");
}

/** Adds the entries the person made of an item, and takes it off the list. */
export const addChecked = (db: Db, t: ToCheck, entries: EntryInput[], rates: Rates) =>
  db.tx(() => {
    settle(db, t.ids, "added");
    addEntries(db, entries, rates);
  });

/** Two messages about money that went from one of the person's accounts to another. */
export function addAsMove(db: Db, t: ToCheck, rates: Rates) {
  const move = t.twin?.move;
  if (!move || t.amount === null) throw new UserError("Choose the accounts yourself, as a transfer.");
  db.tx(() => {
    settle(db, [...t.ids, ...t.twin!.ids], "added");
    addEntries(db, [{ kind: "transfer", category: "", name: "", amount: t.amount!, date: t.date, time: t.time, account: move.from, to_account: move.to, bucket: "", note: "" }], rates);
  });
}

/** Takes an item off the list. A bill found with it stays: only the payment was wrong. */
export const dismiss = (db: Db, t: ToCheck) => db.tx(() => settle(db, [t.id], "dismissed"));
export const undoDismiss = (db: Db, t: ToCheck) => db.run(`UPDATE captured SET status = 'waiting', text = ? WHERE id = ? AND status = 'dismissed'`, t.text, t.id);

/** When the newest payment came in, to notice when the phone has quietly stopped the listener. */
export const lastCaptured = (db: Db) => db.get<{ at: number | null }>(`SELECT MAX(posted_at) AS at FROM captured WHERE kind = 'payment'`)?.at ?? null;
