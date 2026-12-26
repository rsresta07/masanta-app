/**
 * Keeps the widgets on the home screen up to date (`modules/home-widgets`). Needs the installed app on Android: the
 * module is null in Expo Go, on an iPhone and in the browser.
 */
import native, { type WidgetName } from "../modules/home-widgets";
import { UserError } from "./data/db";
import { getDb } from "./data/phoneDb";
import { widgetData } from "./data/widgets";
import { pickPicture, sharePicture } from "./files";
import { onChange } from "./store";

export const hasWidgets = native !== null;

let shown = "";
/** Hands over what the widgets show, when it differs. Runs at start and after every change, so it must not throw. */
export function updateWidgets() {
  if (!native) return;
  try {
    const next = JSON.stringify(widgetData(getDb(), new Date()));
    if (next === shown) return;
    native.update(next);
    shown = next;
  } catch (e) {
    console.error(e);
  }
}

// Several changes in a row are handed over once.
let timer: ReturnType<typeof setTimeout> | undefined;
/** Call once, before the first screen is drawn. */
export function startWidgets() {
  if (!native) return;
  onChange(() => {
    clearTimeout(timer);
    timer = setTimeout(updateWidgets, 300);
  });
}

/** Asks the home screen to add a widget. False when this phone can't be asked. */
export const addWidget = (widget: WidgetName) => native?.pin(widget) ?? false;

/** Lets the person pick a picture and reads the QR code in it. Null when they change their mind. */
export async function pickQr(): Promise<{ text: string; dots: string } | null> {
  if (!native) return null;
  const uri = await pickPicture();
  if (!uri) return null;
  const found = await native.readQr(uri);
  if (!found) throw new UserError("There is no QR code to be found in that picture. Try a sharper one, or cut it closer to the code.");
  return found;
}

export async function shareQr(dots: string, name: string) {
  if (native) await sharePicture(await native.qrPicture(dots, name), name);
}

export const bright = (on: boolean) => native?.bright(on);
