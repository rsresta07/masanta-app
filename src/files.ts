/** Files in and out of the app: the phone's own file picker and share menu. */
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import { localISO } from "./core/bs";
import { exportBackup } from "./data/backup";
import { UserError, type Db } from "./data/db";
import { setSetting } from "./data/schema";

const MAX_BYTES = 50 * 1024 * 1024;

const tooBig = () => new UserError("That file is larger than 50 MB.");

/** Lets the person pick a file. Returns null when they change their mind. */
export async function pickFile(): Promise<Uint8Array | null> {
  if (Platform.OS === "web") return pickInBrowser();
  // Not expo-document-picker: its copy lands where Expo Go on Android does not let a project read.
  // No type filter: phones don't know what a .sql or .sqlite file is and would grey it out.
  const { result: file, canceled } = await File.pickFileAsync();
  if (canceled) return null;
  if (file.size > MAX_BYTES) throw tooBig();
  // On Android this is the person's own file, not a copy: only ever read it, never delete it.
  return file.bytes();
}

/** Lets the person pick a picture and returns its address, to be read only. Null when they change their mind. */
export async function pickPicture(): Promise<string | null> {
  const { result: file, canceled } = await File.pickFileAsync({ mimeTypes: ["image/*"] });
  return canceled ? null : file.uri;
}

/** Opens the share menu for a picture the app has made. */
export async function sharePicture(uri: string, title: string) {
  if (!(await Sharing.isAvailableAsync())) throw new UserError("This device can't share files.");
  await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: title });
}

/** The browser preview has no phone file system. */
async function pickInBrowser() {
  const input = document.createElement("input");
  input.type = "file";
  const file = await new Promise<Blob | null>((done) => {
    input.onchange = () => done(input.files?.[0] ?? null);
    input.oncancel = () => done(null);
    input.click();
  });
  if (!file) return null;
  if (file.size > MAX_BYTES) throw tooBig();
  return new Uint8Array(await file.arrayBuffer());
}

/** Writes a file and opens the share menu: save it to Files or Drive, or send it. */
export async function shareText(name: string, text: string, mimeType: string) {
  if (!(await Sharing.isAvailableAsync())) throw new UserError("This device can't share files.");
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  await file.write(text);
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: name });
}

/** Everything in one file, to keep somewhere other than this phone. */
export async function saveBackup(db: Db) {
  const today = localISO(new Date());
  await shareText(`masanta-backup-${today}.json`, JSON.stringify(exportBackup(db, new Date())), "application/json");
  setSetting(db, "last-backup", today);
}
