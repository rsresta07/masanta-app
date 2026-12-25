import type { Db } from "../src/data/db";
import { nodeDb } from "./nodeDb";

/** A small made-up Cashew backup: salary and spending from March to October 2026, one transfer, one unpaid entry. */
export function cashewFile(path?: string): Db {
  const db = nodeDb(path);
  db.exec(`
    CREATE TABLE wallets (wallet_pk TEXT, name TEXT, currency TEXT);
    CREATE TABLE categories (category_pk TEXT, name TEXT, income INTEGER, colour TEXT, icon_name TEXT, emoji_icon_name TEXT);
    CREATE TABLE transactions (transaction_pk TEXT, name TEXT, note TEXT, category_fk TEXT, wallet_fk TEXT, amount REAL, date_created INTEGER, income INTEGER, paid INTEGER, skip_paid INTEGER);
    INSERT INTO wallets VALUES ('w1', 'Bank', 'npr'), ('w2', 'Cash', 'npr');
    INSERT INTO categories VALUES ('0', 'Balance Correction', 0, NULL, 'charts.png', NULL), ('1', 'Groceries', 0, '0xff43a047', 'organic-food.png', NULL), ('2', 'Movies', 0, NULL, 'popcorn.png', NULL), ('3', 'Salary', 1, NULL, 'cash-bill.png', NULL);
  `);
  let n = 0;
  const add = (cat: string, wallet: string, amount: number, date: Date, paid = 1) =>
    db.run(`INSERT INTO transactions VALUES (?, '', '', ?, ?, ?, ?, ?, ?, 0)`, `t${++n}`, cat, wallet, amount, Math.floor(date.getTime() / 1000), amount > 0 ? 1 : 0, paid);
  for (let month = 2; month <= 9; month++) {
    add("3", "w1", 80000, new Date(2026, month, 20, 12));
    add("1", "w1", -20000 - month * 100, new Date(2026, month, 22, 12));
    add("2", "w1", -3000, new Date(2026, month, 25, 12));
  }
  add("0", "w1", -5000, new Date(2026, 8, 26, 12));
  add("0", "w2", 5000, new Date(2026, 8, 26, 12));
  add("2", "w1", -999, new Date(2026, 9, 28, 12), 0);
  return db;
}
