/**
 * What the phone should tell the person, and when. Only the plan: `src/notices.ts` hands it to the phone.
 * The texts never hold an amount, because they can be read on a locked phone.
 */
import { localDay, localISO, monthLabel, monthOfDay, monthRange, toDay } from "../core/bs";
import { pickCurrentMonth } from "../core/types";
import { bucketStatsFor, SPENDING_BUCKETS } from "../lib/alerts";
import { bucketLabel } from "../lib/buckets";
import { backupDay } from "./backup";
import { isAutoOn } from "./cashewSync";
import type { Db } from "./db";
import { loadMonths } from "./months";
import { dueDays, listAllowances, loadRules, monthlyCost } from "./recurring";
import { getSetting, isCaptureOn, setSetting } from "./schema";

export const NOTICE_GROUPS = [
  { key: "bills", label: "Bills", hint: "Two days before, and on the day" },
  { key: "limits", label: "Budget and limits", hint: "When 80% is used, and when all of it is" },
  { key: "quiet", label: "Nothing added", hint: "After 3 days, and after 7" },
  { key: "month", label: "End of the month", hint: "Its last two days" },
  { key: "backup", label: "Backup", hint: "A month after the last one" },
] as const;
export type NoticeGroup = (typeof NOTICE_GROUPS)[number]["key"];

export interface Notice {
  /** The same notice always has the same id, so it is never planned twice. */
  id: string;
  at: Date;
  title: string;
  body: string;
  /** The page a tap opens. */
  href: "/" | "/captured" | "/bills" | "/budget" | "/entry" | "/import" | "/settings/backup";
}

const AHEAD = 30; // days
const MORNING = 9;
const EVENING = 19;

export const noticesOn = (db: Db) => getSetting(db, "notices") === "1";
const offGroups = (db: Db) => getSetting(db, "notices-off").split(",").filter(Boolean);
export const groupOn = (db: Db, g: NoticeGroup) => !offGroups(db).includes(g);
export function setGroup(db: Db, g: NoticeGroup, on: boolean) {
  setSetting(db, "notices-off", [...offGroups(db).filter((x) => x !== g), ...(on ? [] : [g])].join(","));
  if (on && g === "limits") markLimitsSeen(db, new Date());
}

const at = (day: number, hour: number) => {
  const [y, m, d] = [new Date(day * 86_400_000).getUTCFullYear(), new Date(day * 86_400_000).getUTCMonth(), new Date(day * 86_400_000).getUTCDate()];
  return new Date(y, m, d, hour);
};
const names = (list: string[]) => (list.length > 3 ? `${list.slice(0, 2).join(", ")} and ${list.length - 2} more` : list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : list[0]);

/** Everything to say in the next 30 days, soonest first. */
export function planNotices(db: Db, now: Date): Notice[] {
  if (!noticesOn(db)) return [];
  const today = localDay(now);
  const out: Notice[] = [];

  if (groupOn(db, "bills")) {
    const due = new Map<number, string[]>();
    const soon = new Map<number, string[]>();
    const add = (map: Map<number, string[]>, day: number, name: string) => map.set(day, [...(map.get(day) ?? []), name]);
    for (const r of loadRules(db)) {
      if (r.kind !== "expense") continue;
      for (const d of dueDays(r, today, today + AHEAD + 2)) {
        add(due, d, r.name);
        if (monthlyCost({ ...r, amount: 1 }) < 4) add(soon, d - 2, r.name); // every week or more often, once is enough
      }
    }
    for (const [d, list] of due) out.push({ id: `bills:${d}`, at: at(d, MORNING), title: "Due today", body: names(list), href: "/bills" });
    for (const [d, list] of soon) out.push({ id: `bills-soon:${d}`, at: at(d, MORNING), title: "Due in 2 days", body: names(list), href: "/bills" });
  }

  if (groupOn(db, "quiet")) {
    const last = db.get<{ d: string | null }>(`SELECT MAX(date) AS d FROM entries WHERE date <= ?`, localISO(now))?.d;
    const cashew = isAutoOn(db);
    const capture = isCaptureOn(db);
    for (const n of last ? [3, 7] : []) {
      out.push({
        id: `quiet:${n}`, at: at(toDay(last!) + n, EVENING), title: `Nothing added for ${n} days`,
        body: cashew ? "Export from Cashew, then open Masanta to bring it in." : capture ? "Check the payments that came in, and add what you paid in cash." : "Add what you spent while you still remember it.",
        href: cashew ? "/import" : capture ? "/captured" : "/entry",
      });
    }
  }

  if (groupOn(db, "month")) {
    for (const m of [monthOfDay(today), monthOfDay(today) + 1]) {
      const end = monthRange(m)[1];
      const name = monthLabel(m).split(" ")[0];
      out.push({ id: `month:${end - 1}`, at: at(end - 1, EVENING), title: `${name} ends tomorrow`, body: "See what is left, and what next month will likely cost.", href: "/" });
      out.push({ id: `month:${end}`, at: at(end, EVENING), title: `${name} ends today`, body: "Add what is missing, so the next forecast is right.", href: "/" });
    }
  }

  const backup = groupOn(db, "backup") ? backupDay(db, now) : null;
  // When it is already due Home says so too, so this waits until tomorrow evening.
  if (backup !== null) out.push({ id: "backup", at: at(Math.max(backup, today + 1), EVENING), title: "Time for a backup", body: "Your entries are only on this phone. Keep a copy somewhere else.", href: "/settings/backup" });

  const end = at(today + AHEAD, 24).getTime();
  return out.filter((n) => n.at.getTime() > now.getTime() && n.at.getTime() <= end).sort((a, b) => a.at.getTime() - b.at.getTime());
}

// ---- budget and limits: said at once, when an entry reaches them ----

interface Reached {
  key: string;
  name: string;
  over: boolean;
}

/** Budgets and limits of this month with 80% or more used. */
function reached(db: Db, now: Date): { month: string; list: Reached[] } {
  const month = pickCurrentMonth(loadMonths(db, now));
  if (!month) return { month: "", list: [] };
  const list: Reached[] = [];
  const add = (key: string, name: string, ratio: number) => {
    if (ratio >= 0.8) list.push({ key, name, over: ratio >= 1 });
  };
  if (month.budget > 0) {
    for (const b of bucketStatsFor(month)) {
      if ((SPENDING_BUCKETS as readonly string[]).includes(b.bucket) && b.target > 0) add(b.bucket, bucketLabel(b.bucket), b.ratio);
    }
  }
  for (const a of listAllowances(db, now)) {
    if (a.available > 0 || a.spent > 0) add(`limit:${a.category.toLowerCase()}`, a.category, a.available > 0 ? a.spent / a.available : 2);
  }
  return { month: month.name, list };
}

/** What was said this month: key to 80 or 100. */
function said(db: Db, month: string): Record<string, number> {
  const kept = JSON.parse(getSetting(db, "notices-said") || "{}") as { month?: string; keys?: Record<string, number> };
  return kept.month === month ? (kept.keys ?? {}) : {};
}

/** Budgets and limits that newly reached 80% or 100%, as one notice. Each is said once a month. */
export function newLimitNotice(db: Db, now: Date): Notice | null {
  if (!noticesOn(db) || !groupOn(db, "limits")) return null;
  const { month, list } = reached(db, now);
  const before = said(db, month);
  const news = list.filter((r) => (before[r.key] ?? 0) < (r.over ? 100 : 80));
  if (!news.length) return null;
  markLimitsSeen(db, now);
  const over = news.filter((r) => r.over).map((r) => r.name);
  const near = news.filter((r) => !r.over).map((r) => r.name);
  const body = [over.length && `Used up: ${names(over)}.`, near.length && `Almost used up: ${names(near)}.`].filter(Boolean).join(" ");
  return { id: "limits", at: now, title: "Budget and limits", body, href: "/budget" };
}

/** Counts what is reached now as said: when switched on, only what comes after is news. */
export function markLimitsSeen(db: Db, now: Date) {
  const { month, list } = reached(db, now);
  const keys = said(db, month);
  for (const r of list) keys[r.key] = Math.max(keys[r.key] ?? 0, r.over ? 100 : 80);
  setSetting(db, "notices-said", JSON.stringify({ month, keys }));
}

export function setNotices(db: Db, on: boolean, now: Date) {
  setSetting(db, "notices", on ? "1" : "");
  if (on) markLimitsSeen(db, now);
}
