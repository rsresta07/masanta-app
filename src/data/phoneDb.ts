/** The one real database: a file in the app's private storage, opened through expo-sqlite. */
import { deserializeDatabaseSync, openDatabaseSync, type SQLiteDatabase } from "expo-sqlite";
import { NOT_CASHEW } from "../core/cashew";
import { transactions, UserError, type Db } from "./db";
import { ensureMonths } from "./months";
import { migrate } from "./schema";

function wrap(raw: SQLiteDatabase): Db {
  return {
    all: (sql, ...p) => raw.getAllSync(sql, p),
    get: (sql, ...p) => raw.getFirstSync(sql, p),
    run: (sql, ...p) => {
      const r = raw.runSync(sql, p);
      return { id: r.lastInsertRowId, changes: r.changes };
    },
    exec: (sql) => raw.execSync(sql),
    tx: transactions((sql) => raw.execSync(sql)),
  };
}

let db: Db | undefined;

/** Opens the database on first use: creates the tables and the current month if they are missing. */
export function getDb(): Db {
  if (!db) {
    const opened = wrap(openDatabaseSync("budget.db"));
    // Saves go to a log beside the file first: much less writing to the phone's storage per change.
    opened.get("PRAGMA journal_mode = WAL");
    opened.exec("PRAGMA synchronous = NORMAL");
    migrate(opened);
    ensureMonths(opened, new Date());
    db = opened;
  }
  return db;
}

/** Opens another app's SQLite file in memory, uses it and throws it away. The file itself is never touched. */
export function withForeignDb<T>(bytes: Uint8Array, read: (db: Db) => T): T {
  const header = "SQLite format 3\0";
  if (bytes.length < 100 || [...header].some((c, i) => bytes[i] !== c.charCodeAt(0))) throw new UserError(NOT_CASHEW);
  // Bytes 18 and 19 set to 2 mean "write-ahead log", which a database in memory can't have. 1 is the plain mode.
  if (bytes[18] === 2) bytes[18] = 1;
  if (bytes[19] === 2) bytes[19] = 1;
  const raw = deserializeDatabaseSync(bytes);
  try {
    return read(wrap(raw));
  } finally {
    raw.closeSync();
  }
}
