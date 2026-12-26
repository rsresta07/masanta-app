/** The QR code people scan to pay into an account. One per account. */
import { qrSize } from "../lib/qr";
import { UserError, type Db } from "./db";

export interface AccountQr {
  account: string;
  /** See `lib/qr.ts`. */
  dots: string;
  /** Shown in the My QR widget, where anyone holding the unlocked phone sees it. */
  widget: boolean;
}

export const listQrs = (db: Db): AccountQr[] =>
  db.all<{ account: string; dots: string; widget: number }>(`SELECT account, dots, widget FROM account_qrs ORDER BY account`).map((q) => ({ account: q.account, dots: q.dots, widget: !!q.widget }));

export const getQr = (db: Db, account: string) => listQrs(db).find((q) => q.account.toLowerCase() === account.toLowerCase()) ?? null;

/** Another picture for the same account keeps the choice about the widget. */
export function saveQr(db: Db, account: string, dots: string) {
  if (!qrSize(dots)) throw new UserError("That is not a QR code.");
  db.run(`INSERT INTO account_qrs (account, dots) VALUES (?, ?) ON CONFLICT (account) DO UPDATE SET dots = excluded.dots`, account, dots);
}

export const setQrInWidget = (db: Db, account: string, on: boolean) => db.run(`UPDATE account_qrs SET widget = ? WHERE account = ?`, on ? 1 : 0, account);

export const removeQr = (db: Db, account: string) => db.run(`DELETE FROM account_qrs WHERE account = ?`, account);
