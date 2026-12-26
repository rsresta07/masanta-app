/**
 * How screens read and change data.
 *
 *   const goals = useData((db, now) => listGoals(db, now));   // read; runs again after every change
 *   const error = change((db) => deleteGoal(db, "Laptop"));   // write; "" when it worked
 *
 * The database is a file on the phone, so reading takes a few milliseconds and needs no loading state.
 */
import { useMemo, useSyncExternalStore } from "react";
import { Appearance } from "react-native";
import { UserError, type Db } from "./data/db";
import { collectPayments, mayReadPayments, syncCapture } from "./capture";
import { mayReadDownloads, updateFromExports } from "./cashewFolder";
import { localISO } from "./core/bs";
import { waitForBills } from "./data/captured";
import { ensureMonths } from "./data/months";
import { getDb } from "./data/phoneDb";
import { addDue } from "./data/repeats";
import { getSetting, loadCalendar, setSetting } from "./data/schema";
import { getWorkspace } from "./data/workspace";
import { setAmountsHidden } from "./lib/privacy";

// A counter that goes up after every change. Screens listen to it and read again.
let version = 0;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

/** Runs after every change. For what follows the data without being a screen, such as notifications. */
export const onChange = subscribe;

export function refresh() {
  version++;
  listeners.forEach((fn) => fn());
}

export function useData<T>(read: (db: Db, now: Date) => T, deps: unknown[] = []): T {
  const v = useSyncExternalStore(subscribe, () => version, () => version);
  // `read` is a new function on every render; the version and `deps` say when the answer can differ.
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/use-memo
  return useMemo(() => read(getDb(), new Date()), [v, ...deps]);
}

// Several parts of a screen use the workspace, so it is worked out once per change.
let cached: { version: number; value: ReturnType<typeof getWorkspace> } | undefined;
export const useWorkspace = () =>
  useData((db, now) => {
    if (cached?.version !== version) cached = { version, value: getWorkspace(db, now) };
    return cached.value;
  });

export function errorText(e: unknown): string {
  if (e instanceof UserError) return e.message;
  console.error(e);
  return "Something went wrong. Nothing was changed.";
}

/** Runs a change, all of it or nothing, then updates every screen. Returns the problem in words, or "" when it worked. */
export function change(work: (db: Db, now: Date) => void): string {
  try {
    const db = getDb();
    db.tx(() => work(db, new Date()));
  } catch (e) {
    loadCalendar(getDb()); // the stored choice was rolled back, so the one in memory has to follow
    return errorText(e);
  }
  refresh();
  return "";
}

/** Differs when a screen could show something else: another day, any write, or files or payments that may be read now. */
const state = () => [localISO(new Date()), getDb().get<{ n: number }>("SELECT total_changes() AS n")?.n, mayReadDownloads(), mayReadPayments()].join();
let shown = "";

/**
 * The app came to the front: a new day, or even a new month, may have started, or Cashew saved a new export.
 * It runs at every start, so nothing here may throw: the app would close each time it is opened.
 */
export function wakeUp() {
  try {
    ensureMonths(getDb(), new Date());
    addDue(getDb(), new Date());
    waitForBills(getDb(), new Date());
  } catch (e) {
    console.error(e);
  }
  const now = state();
  if (now !== shown) refresh(); // otherwise every screen would be worked out again for nothing
  shown = now;
  syncCapture();
  updateFromExports().then((changed) => changed && refresh(), console.error);
  takePayments();
}

/** Payments to check that the phone has noted since the last look. */
export const takePayments = () => collectPayments().then((changed) => changed && refresh(), console.error);

// After choosing a sender, its message may still be in the notification list.
onChange(() => void (syncCapture() && takePayments()));

// ---- preferences ----
export type ThemeChoice = "system" | "light" | "dark";
export const useSetting = (key: string) => useData((db) => getSetting(db, key), [key]);

const applyTheme = (t: string) => Appearance.setColorScheme?.(t === "light" || t === "dark" ? t : "unspecified");

export function setTheme(t: ThemeChoice) {
  setSetting(getDb(), "theme", t);
  applyTheme(t);
  refresh();
}
export function setHidden(hidden: boolean) {
  setSetting(getDb(), "hide-amounts", hidden ? "1" : "");
  setAmountsHidden(hidden);
  refresh();
}
/** Called once, before the first screen is drawn. */
export function loadPreferences() {
  const db = getDb();
  loadCalendar(db);
  setAmountsHidden(getSetting(db, "hide-amounts") === "1");
  applyTheme(getSetting(db, "theme"));
  shown = state();
}
