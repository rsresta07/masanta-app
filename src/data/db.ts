/**
 * The few database calls the app uses. Everything in `data/` and `core/` takes a `Db`, never the Expo
 * module itself, so the same code runs on the phone (expo-sqlite) and in tests (Node's SQLite).
 */
export type Param = string | number | null;

export interface Db {
  all<T>(sql: string, ...params: Param[]): T[];
  get<T>(sql: string, ...params: Param[]): T | null;
  run(sql: string, ...params: Param[]): { id: number; changes: number };
  exec(sql: string): void;
  /** All or nothing: an error inside undoes everything. Inside another one, only its own part. */
  tx<T>(work: () => T): T;
}

/** Makes `tx` for a database. A savepoint works like a transaction, and also inside one. */
export function transactions(exec: (sql: string) => void): Db["tx"] {
  let depth = 0;
  return (work) => {
    const point = `level_${depth}`;
    exec(`SAVEPOINT ${point}`);
    depth++;
    try {
      const out = work();
      exec(`RELEASE ${point}`);
      return out;
    } catch (e) {
      exec(`ROLLBACK TO ${point}`);
      exec(`RELEASE ${point}`);
      throw e;
    } finally {
      depth--;
    }
  };
}

/** A problem the person can fix; its message is shown as it is. */
export class UserError extends Error {}
