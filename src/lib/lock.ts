/** When the app has to be unlocked again. The lock itself is `src/lock.ts`. */

/** Seconds away from the app before it locks, as stored in the setting `app-lock-after`. */
export const LOCK_AFTER = [
  { value: 0, label: "At once" },
  { value: 60, label: "After 1 minute" },
  { value: 300, label: "After 5 minutes" },
];
const USUAL = 60;

export const lockAfter = (setting: string): number => LOCK_AFTER.find((o) => setting !== "" && o.value === Number(setting))?.value ?? USUAL;

/** Closing the phone's own PIN screen also counts as coming back. That takes far less than this. */
const BLINK_MS = 1000;
export const wasAway = (leftAt: number, now: number) => now < leftAt || now - leftAt >= BLINK_MS;

/** A clock set back to before the person left locks too, or changing the time would be a way in. */
export const mustLock = (leftAt: number, now: number, afterSeconds: number) => wasAway(leftAt, now) && (now < leftAt || now - leftAt >= afterSeconds * 1000);
