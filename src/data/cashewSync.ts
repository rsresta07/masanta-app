/**
 * Keeps the app up to date from newer Cashew exports without asking anything. The first import is always
 * checked by the person; what they chose then is used again here. Finding the file is `src/cashewFolder.ts`.
 */
import { monthLabel } from "../core/bs";
import type { CashewResult } from "../core/cashew";
import { importCashew, type CashewOptions } from "./cashewImport";
import { UserError, type Db } from "./db";
import { getSetting, setSetting } from "./schema";

export type CashewParts = Pick<CashewOptions, "transactions" | "goals" | "recurring" | "limits">;
/** The export the figures come from. */
export interface ExportMark {
  name: string;
  modified: number;
  /** When it was read here, as an ISO time. */
  at: string;
}

const read = <T>(db: Db, key: string): T | null => JSON.parse(getSetting(db, key) || "null") as T | null;

export const isAutoOn = (db: Db) => getSetting(db, "cashew-auto") === "1";
export const setAuto = (db: Db, on: boolean) => setSetting(db, "cashew-auto", on ? "1" : "");
export const lastExport = (db: Db) => read<ExportMark>(db, "cashew-export");
/** What the person chose to bring in, or null when no import was checked yet. */
export const chosenParts = (db: Db) => read<CashewParts>(db, "cashew-parts");

const itemKeys = (res: CashewResult) => ({
  goals: res.goals.map((g) => `goal:${g.name.toLowerCase()}`),
  recurring: res.recurring.map((r) => `rule:${r.income ? "in" : "out"}:${r.name.toLowerCase()}`),
  limits: res.limits.map((l) => `limit:${l.name.toLowerCase()}`),
});

/** Call after every import. Remembers what was offered, so something deleted here does not come back. */
export function rememberImport(db: Db, res: CashewResult, parts: CashewParts, file: Omit<ExportMark, "at"> | null, now: Date) {
  const offered = new Set([...(read<string[]>(db, "cashew-offered") ?? []), ...Object.values(itemKeys(res)).flat()]);
  setSetting(db, "cashew-offered", JSON.stringify([...offered]));
  setSetting(db, "cashew-parts", JSON.stringify(parts));
  if (file) setSetting(db, "cashew-export", JSON.stringify({ ...file, at: now.toISOString() }));
}

/** Forgets everything about Cashew. For starting over, so erased data does not come back by itself. */
export const forgetCashew = (db: Db) =>
  db.run(`DELETE FROM settings WHERE key IN ('cashew-auto', 'cashew-parts', 'cashew-offered', 'cashew-export', 'cashew-problem')`);

/** Goals, bills and limits not seen in an export before, plus goals that still exist here and need new figures. */
function withoutDeleted(db: Db, res: CashewResult): CashewResult {
  const offered = new Set(read<string[]>(db, "cashew-offered") ?? []);
  const keys = itemKeys(res);
  return {
    ...res,
    goals: res.goals.filter((g, i) => !offered.has(keys.goals[i]) || db.get(`SELECT 1 FROM goals WHERE name = ?`, g.name)),
    recurring: res.recurring.filter((_, i) => !offered.has(keys.recurring[i])),
    limits: res.limits.filter((_, i) => !offered.has(keys.limits[i])),
  };
}

/** Months since the first Cashew entry whose totals were changed here, so an export no longer updates them. Oldest first. */
export const changedMonths = (db: Db) =>
  db.all<{ name: string }>(
    `SELECT name FROM months WHERE source = '' AND end_date >= (SELECT MIN(date) FROM entries WHERE external_id LIKE 'cashew:%')
       AND (total_net_income > 0 OR lent <> 0 OR EXISTS (SELECT 1 FROM month_expenses WHERE month_id = months.id AND amount > 0)) ORDER BY start_date`,
  ).map((m) => m.name);

/** Whether the next export will write this month again, so what is typed here in it would stop that. */
export const followsCashew = (db: Db, monthId: number) => isAutoOn(db) && !!chosenParts(db) && !!db.get(`SELECT 1 FROM months WHERE id = ? AND source = 'cashew'`, monthId);

const FEW = 20;

/**
 * Brings in a newer export with the choices made before. `takeBack` names months that should show
 * Cashew's figures again; what was typed here in them goes, after a safety copy.
 */
export function updateFromCashew(db: Db, res: CashewResult, file: Omit<ExportMark, "at">, now: Date, takeBack: string[] = []) {
  const parts = chosenParts(db);
  if (!parts) throw new UserError("Import from Cashew once yourself first.");
  // A new or emptied Cashew also makes an export. Never let that wipe out years of entries unseen.
  const have = db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM entries WHERE external_id LIKE 'cashew:%'`)?.n ?? 0;
  if (have > FEW && res.transactions.length < have / 2) {
    throw new UserError("The newest Cashew export has far fewer entries than before, so it was not used. If it is right, choose the file yourself.");
  }
  // What a category is was decided here; a guess is only for new ones.
  const known = new Map(db.all<{ name: string; bucket: string }>(`SELECT name, bucket FROM categories WHERE bucket <> '' AND is_default = 0`).map((c) => [c.name.toLowerCase(), c.bucket]));
  const buckets: Record<string, string> = {};
  for (const { name } of res.looks) {
    const bucket = known.get(name.toLowerCase());
    if (bucket) buckets[name] = bucket;
  }
  const inFile = new Set(res.months.map((m) => monthLabel(m.month)));
  const n = importCashew(db, withoutDeleted(db, res), { ...parts, existing: "keep", buckets, take_back: takeBack.filter((m) => inFile.has(m)) }, now);
  rememberImport(db, res, parts, file, now);
  return n;
}
