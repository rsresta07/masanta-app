/** What the app remembers between Cashew imports. Its own file because both the backup and the import need it. */
import type { Db } from "./db";
import { getSetting, setSetting } from "./schema";

export interface CashewParts {
  transactions: boolean;
  goals: boolean;
  recurring: boolean;
  limits: boolean;
}
export interface CashewMemory {
  parts: CashewParts;
  /** Goals, bills and limits seen in an export, so one deleted here does not come back. */
  offered: string[];
}

const read = <T>(db: Db, key: string): T | null => JSON.parse(getSetting(db, key) || "null") as T | null;

/** What the person chose to bring in, or null when no import was checked yet. */
export const chosenParts = (db: Db) => read<CashewParts>(db, "cashew-parts");
export const offeredBefore = (db: Db) => read<string[]>(db, "cashew-offered") ?? [];

export function rememberChoices(db: Db, { parts, offered }: CashewMemory) {
  setSetting(db, "cashew-parts", JSON.stringify(parts));
  setSetting(db, "cashew-offered", JSON.stringify(offered));
}

/** For the backup. The switch for updating by itself is not in it: another phone has to be allowed to read files first. */
export function cashewMemory(db: Db): CashewMemory | null {
  const parts = chosenParts(db);
  return parts && { parts, offered: offeredBefore(db) };
}

/** Takes the choices from a backup, whose file anyone could have edited. */
export function restoreCashewMemory(db: Db, m: CashewMemory) {
  if (!m.parts || typeof m.parts !== "object") return;
  const on = (k: keyof CashewParts) => m.parts[k] === true;
  rememberChoices(db, {
    parts: { transactions: on("transactions"), goals: on("goals"), recurring: on("recurring"), limits: on("limits") },
    offered: Array.isArray(m.offered) ? m.offered.filter((k) => typeof k === "string") : [],
  });
}
