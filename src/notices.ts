/**
 * Hands the plan of `data/notices.ts` to the phone, which shows each notice at its time, also while the app is
 * closed. Nothing is sent over the internet. Each part is imported by itself: the package's own start file also
 * loads the part for push messages, which this app must not have (`AGENTS.md` M-16).
 */
import { cancelAllScheduledNotificationsAsync } from "expo-notifications/build/cancelAllScheduledNotificationsAsync";
import { AndroidImportance } from "expo-notifications/build/NotificationChannelManager.types";
import { getPermissionsAsync, requestPermissionsAsync } from "expo-notifications/build/NotificationPermissions";
import { SchedulableTriggerInputTypes } from "expo-notifications/build/Notifications.types";
import { setNotificationHandler } from "expo-notifications/build/NotificationsHandler";
import { scheduleNotificationAsync } from "expo-notifications/build/scheduleNotificationAsync";
import { setNotificationChannelAsync } from "expo-notifications/build/setNotificationChannelAsync";
import { Platform } from "react-native";
import { getDb } from "./data/phoneDb";
import { newLimitNotice, noticesOn, planNotices, setNotices, type Notice } from "./data/notices";
import { change, onChange } from "./store";

const CHANNEL = "reminders";
/** The browser preview has no notifications. */
export const canNotify = Platform.OS !== "web";

const content = (n: Notice) => ({ title: n.title, body: n.body, data: { href: n.href } });

let planned = "";
let running = false;
let again = false;

/** Replaces what the phone was asked to show. Only when something differs, because it runs after every change. */
async function plan() {
  if (!canNotify) return;
  if (running) {
    again = true;
    return;
  }
  running = true;
  try {
    do {
      again = false;
      const db = getDb();
      const now = new Date();
      const list = planNotices(db, now);
      const next = JSON.stringify(list);
      if (next !== planned) {
        planned = "";
        await cancelAllScheduledNotificationsAsync();
        for (const n of list) await scheduleNotificationAsync({ identifier: n.id, content: content(n), trigger: { type: SchedulableTriggerInputTypes.DATE, date: n.at, channelId: CHANNEL } });
        planned = next;
      }
      const limit = newLimitNotice(db, now);
      if (limit) await scheduleNotificationAsync({ identifier: limit.id, content: content(limit), trigger: { channelId: CHANNEL } });
    } while (again);
  } catch (e) {
    console.error(e); // it runs at every start, so it must not throw
  } finally {
    running = false;
  }
}

// Several changes in a row are planned once.
let timer: ReturnType<typeof setTimeout> | undefined;
export function planSoon() {
  clearTimeout(timer);
  timer = setTimeout(() => void plan(), 500);
}

/** Call once, before the first screen is drawn. */
export function startNotices() {
  if (!canNotify) return;
  setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) });
  onChange(planSoon);
  if (noticesOn(getDb())) makeChannel().catch(console.error);
}

/** Android sorts notifications by channel, and asks for permission only once there is one. */
const makeChannel = () => setNotificationChannelAsync(CHANNEL, { name: "Reminders", importance: AndroidImportance.DEFAULT });

export const mayNotify = async () => !canNotify || (await getPermissionsAsync()).granted;

/** Switches them on or off. Says whether the phone allows them. */
export async function turnNotices(on: boolean): Promise<{ problem: string; allowed: boolean }> {
  let allowed = true;
  try {
    if (on && canNotify) {
      await makeChannel();
      allowed = (await requestPermissionsAsync()).granted;
    }
  } catch (e) {
    console.error(e);
    return { problem: "The phone could not switch notifications on.", allowed: false };
  }
  return { problem: change((db, now) => setNotices(db, on, now)), allowed };
}
