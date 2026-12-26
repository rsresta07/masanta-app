/** Our own native module that reads payment notifications (Android only). It is null in Expo Go, on an iPhone and in the browser. */
import { requireOptionalNativeModule } from "expo";

export interface PhoneApp {
  app: string;
  label: string;
  /** An app for text messages: it needs a sender, or private messages would be looked at too. */
  texting: boolean;
}
interface PaymentCapture {
  isAllowed(): boolean;
  openAccess(): void;
  openAppInfo(): void;
  listApps(): Promise<PhoneApp[]>;
  /** Who wrote the notifications an app shows right now. */
  sendersNow(app: string): string[];
  configure(on: boolean, since: number, sources: { app: string; sender: string }[]): void;
  waiting(): Promise<{ id: number; key: string; app: string; sender: string; text: string; postedAt: number }[]>;
  forget(upToId: number): Promise<void>;
}

export default requireOptionalNativeModule<PaymentCapture>("PaymentCapture");
