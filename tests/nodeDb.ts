/// <reference types="node" />
/** The `Db` interface on Node's own SQLite, so tests run the same code as the phone. */
import { DatabaseSync } from "node:sqlite";
import { transactions, type Db } from "../src/data/db";
import { loadCalendar, migrate } from "../src/data/schema";

export function nodeDb(path = ":memory:", readOnly = false): Db {
  const raw = new DatabaseSync(path, { readOnly });
  return {
    all: <T>(sql: string, ...p: (string | number | null)[]) => raw.prepare(sql).all(...p) as T[],
    get: <T>(sql: string, ...p: (string | number | null)[]) => (raw.prepare(sql).get(...p) as T | undefined) ?? null,
    run: (sql, ...p) => {
      const r = raw.prepare(sql).run(...p);
      return { id: Number(r.lastInsertRowid), changes: Number(r.changes) };
    },
    exec: (sql) => raw.exec(sql),
    tx: transactions((sql) => raw.exec(sql)),
  };
}

export function freshDb(): Db {
  const db = nodeDb();
  migrate(db);
  loadCalendar(db); // the test before may have used English months
  return db;
}
