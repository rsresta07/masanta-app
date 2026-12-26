/**
 * The lock on the app. It asks for what the phone itself is unlocked with: fingerprint, face, PIN, pattern or
 * password. There is no PIN of our own, because a forgotten one would lock the person out of data that exists
 * nowhere else. `features/LockCover.tsx` draws it.
 */
import { authenticateAsync, getEnrolledLevelAsync, SecurityLevel } from "expo-local-authentication";
import { allowScreenCaptureAsync, disableAppSwitcherProtectionAsync, enableAppSwitcherProtectionAsync, preventScreenCaptureAsync } from "expo-screen-capture";
import { useSyncExternalStore } from "react";
import { AppState, Keyboard, Platform } from "react-native";
import { UserError } from "./data/db";
import { getDb } from "./data/phoneDb";
import { getSetting, setSetting } from "./data/schema";
import { lockAfter, mustLock, wasAway } from "./lib/lock";
import { refresh } from "./store";

interface LockState {
  /** Nothing may be seen or used until the person proves who they are. */
  locked: boolean;
  /** The app is not in front. It is covered, so nothing shows for a moment when it comes back. */
  away: boolean;
  problem: string;
}
let state: LockState = { locked: false, away: false, problem: "" };
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
function set(next: Partial<LockState>) {
  state = { ...state, ...next };
  listeners.forEach((fn) => fn());
}
const read = () => state;
export const useLock = () => useSyncExternalStore(subscribe, read, read);

/** "1" is on. "lost" means the phone's own screen lock was removed, which switched this one off. */
const isOn = () => getSetting(getDb(), "app-lock") === "1";

let leftAt: number | null = null;
let asking = false;

/** Keeps the app out of screenshots and blank in the list of recent apps. */
function hideFromPhone(on: boolean) {
  const calls = on ? [preventScreenCaptureAsync("lock")] : [allowScreenCaptureAsync("lock")];
  if (Platform.OS === "ios") calls.push(on ? enableAppSwitcherProtectionAsync() : disableAppSwitcherProtectionAsync());
  Promise.all(calls).catch(console.error);
}

/** Call once, before the first screen is drawn. */
export function loadLock() {
  if (!isOn()) return;
  state = { locked: true, away: false, problem: "" };
  leftAt = 0; // so that the first `cameBack` asks
  hideFromPhone(true);
}

/** Asks the phone. Returns "none" when the phone has no screen lock to ask for. */
async function ask(message: string): Promise<"yes" | "no" | "none"> {
  if (asking) return "no";
  asking = true;
  try {
    if ((await getEnrolledLevelAsync()) === SecurityLevel.NONE) return "none";
    const res = await authenticateAsync({ promptMessage: message, requireConfirmation: false });
    if (!res.success && res.error === "lockout") throw new UserError("Too many tries. Wait a moment, or use the phone's PIN.");
    return res.success ? "yes" : "no";
  } finally {
    asking = false;
    // The person went elsewhere instead of answering.
    if (AppState.currentState === "background") wentAway();
  }
}

export async function unlock() {
  try {
    const answer = await ask("Unlock Masanta");
    if (answer === "no") return;
    if (answer === "none") {
      // Refusing would lock the person out for good. Removing the phone's lock took its PIN, so this is no way in.
      setSetting(getDb(), "app-lock", "lost");
      hideFromPhone(false);
      refresh();
    }
    leftAt = null;
    set({ locked: false, away: false, problem: "" });
  } catch (e) {
    if (!(e instanceof UserError)) console.error(e);
    set({ problem: e instanceof UserError ? e.message : "The phone could not check that it is you. Try again." });
  }
}

/** For something outside the cover, such as the crash page. True when the person may see the data. */
export async function mayOpen(): Promise<boolean> {
  if (state.locked) await unlock();
  return !state.locked;
}

export function wentAway() {
  if (asking || !isOn()) return; // the phone's PIN screen also puts the app in the background
  leftAt ??= Date.now();
  Keyboard.dismiss();
  set({ away: true });
}

export function cameBack() {
  if (leftAt === null || asking) return;
  const [left, now] = [leftAt, Date.now()];
  leftAt = null;
  set({ away: false, locked: state.locked || mustLock(left, now, lockAfter(getSetting(getDb(), "app-lock-after"))) });
  if (state.locked && wasAway(left, now)) void unlock();
}

/** Switches the lock on or off. Both ask first. Returns the problem in words, or "". */
export async function setLock(on: boolean): Promise<string> {
  try {
    const answer = await ask(on ? "Lock Masanta" : "Switch the lock off");
    if (answer === "none" && on) return "This phone has no screen lock. Set a PIN or fingerprint in the phone's settings first.";
    if (answer === "no") return "";
    setSetting(getDb(), "app-lock", on ? "1" : "");
    leftAt = null;
    set({ locked: false, away: false, problem: "" });
    hideFromPhone(on);
    refresh();
    return "";
  } catch (e) {
    if (!(e instanceof UserError)) console.error(e);
    return e instanceof UserError ? e.message : "The phone could not check that it is you. Nothing was changed.";
  }
}
