/** Our own native module that reads payment notifications (Android only). It is null in Expo Go, on an iPhone and in the browser. */
import { requireOptionalNativeModule } from "expo";

export interface PhoneApp {
  app: string;
  label: string;
  /** An app for text messages: it needs a sender, or private messages would be looked at too. */
  texting: boolean;
  /** The one that gets the SMS on this phone. */
  sms: boolean;
}
/** What became of a message that is in the notification list now. */
export interface Seen {
  app: string;
  sender: string;
  /** Not a chosen sender, from before this was switched on, a login code, or without an amount. */
  why: "kept" | "sender" | "early" | "code" | "amount";
}
export interface Look {
  /** Whether Android has the listener running. If not, it was just asked to start it. */
  running: boolean;
  seen: Seen[];
}
interface PaymentCapture {
  isAllowed(): boolean;
  openAccess(): void;
  openAppInfo(): void;
  listApps(): Promise<PhoneApp[]>;
  /** Who wrote the notifications an app shows right now. */
  sendersNow(app: string): string[];
  configure(on: boolean, since: number, sources: { app: string; sender: string }[]): void;
  /** Reads the notification list again. A message is never kept twice. */
  lookAgain(): Promise<Look>;
  waiting(): Promise<{ id: number; key: string; app: string; sender: string; text: string; postedAt: number }[]>;
  forget(upToId: number): Promise<void>;
}

export default requireOptionalNativeModule<PaymentCapture>("PaymentCapture");
