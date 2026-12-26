/**
 * Takes over the payments that `modules/payment-capture` read from notifications while the app was closed.
 * Needs the installed app on Android: the module is null in Expo Go, on an iPhone and in the browser.
 */
import native, { type PhoneApp } from "../modules/payment-capture";
import { captureSources, storePayments } from "./data/captured";
import { getDb } from "./data/phoneDb";
import { getSetting, isCaptureOn } from "./data/schema";

export type { PhoneApp };
export const canCapture = native !== null;
export const mayReadPayments = () => native?.isAllowed() ?? false;
export const openAccess = () => native?.openAccess();
export const openAppInfo = () => native?.openAppInfo();
export const listApps = async () => (await native?.listApps()) ?? [];
export const sendersNow = (app: string) => native?.sendersNow(app) ?? [];

let told = "";
/** Tells the listener what to look for. Runs at start and after every change, so it does nothing when all is the same. */
export function syncCapture() {
  if (!native) return;
  try {
    const db = getDb();
    const sources = captureSources(db).map(({ app, sender }) => ({ app, sender }));
    const args = [isCaptureOn(db), Number(getSetting(db, "capture-since")) || 0, sources] as const;
    const next = JSON.stringify([...args, native.isAllowed()]);
    if (next === told) return;
    native.configure(...args);
    told = next;
  } catch (e) {
    console.error(e); // it runs at every start, so it must not throw
  }
}

let busy = false;
/** Says whether there is something new to check. */
export async function collectPayments(): Promise<boolean> {
  if (!native || busy) return false;
  busy = true;
  try {
    const list = await native.waiting();
    if (!list.length) return false;
    const added = storePayments(getDb(), list, new Date());
    // Only after they are stored here: an interruption repeats them, and their key stops a second copy.
    await native.forget(list[list.length - 1].id);
    return added > 0;
  } finally {
    busy = false;
  }
}
