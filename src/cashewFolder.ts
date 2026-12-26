/**
 * Finds the exports Cashew saves in Downloads (Android) and brings in the newest one.
 * Needs the installed app: `access` is null in Expo Go, on an iPhone and in the browser.
 */
import { Directory, File } from "expo-file-system";
import access from "../modules/all-files-access";
import { readCashew, type CashewResult } from "./core/cashew";
import { chosenParts, isAutoOn, lastExport, updateFromCashew, type ExportMark } from "./data/cashewSync";
import { UserError, type Db } from "./data/db";
import { getDb, withForeignDb } from "./data/phoneDb";
import { getSetting, setSetting } from "./data/schema";

/** Where Cashew itself saves on Android. */
const DOWNLOADS = "file:///storage/emulated/0/Download";
const EXPORT = /^cashew.*\.(sql|sqlite)$/i;
const MAX_BYTES = 50 * 1024 * 1024;

export const canFindExports = () => access?.isSupported() ?? false;
export const mayReadDownloads = () => access?.isAllowed() ?? false;
export const askToReadDownloads = () => access?.openSettings();

type Export = Omit<ExportMark, "at">;

/** The newest export in Downloads, or null when there is none. */
export function newestExport(): Export | null {
  let best: Export | null = null;
  for (const f of new Directory(DOWNLOADS).list()) {
    if (!(f instanceof File) || !EXPORT.test(f.name)) continue;
    const modified = f.modificationTime ?? 0;
    if (!best || modified > best.modified) best = { name: f.name, modified };
  }
  return best;
}

/** Reads an export. The file belongs to the person: it is never changed, moved or deleted. */
export async function readExport({ name }: Export, now: Date): Promise<CashewResult> {
  const file = new File(DOWNLOADS, name);
  if (file.size > MAX_BYTES) throw new UserError("That file is larger than 50 MB.");
  const res = withForeignDb(await file.bytes(), (db: Db) => {
    if (db.get<{ quick_check: string }>("PRAGMA quick_check")?.quick_check !== "ok") throw new UserError("The newest Cashew export is damaged. Export again in Cashew.");
    return readCashew(db, now);
  });
  if (!res.months.length) throw new UserError("The newest Cashew export has no paid transactions.");
  return res;
}

let busy = false;

/** Brings in the newest export if it was not read before. Says whether anything on the screens can differ. */
export async function updateFromExports(takeBack: string[] = []): Promise<boolean> {
  const db = getDb();
  if (busy || !isAutoOn(db) || !chosenParts(db) || !mayReadDownloads()) return false;
  busy = true;
  const before = getSetting(db, "cashew-problem");
  let problem = "";
  let updated = false;
  try {
    const found = newestExport();
    const last = lastExport(db);
    if (takeBack.length && !found) throw new UserError("There is no Cashew export in Downloads. Export again in Cashew.");
    // `last` can be newer when the person deleted that export: an older one must not undo it.
    if (found && (takeBack.length || !last || found.modified > last.modified)) {
      const now = new Date();
      const data = await readExport(found, now);
      if (!isAutoOn(db)) return false; // switched to another source meanwhile
      updateFromCashew(db, data, found, now, takeBack);
      updated = true;
    }
  } catch (e) {
    if (!(e instanceof UserError)) console.error(e);
    problem = e instanceof UserError ? e.message : "The newest Cashew export could not be read. Export again in Cashew.";
  } finally {
    busy = false;
  }
  setSetting(db, "cashew-problem", problem);
  return updated || problem !== before;
}
