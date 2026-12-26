/** Our own native module: the widgets on the home screen, and reading QR codes from pictures (Android only). Null in Expo Go, on an iPhone and in the browser. */
import { requireOptionalNativeModule } from "expo";

export type WidgetName = "add" | "month" | "goal" | "qr";

interface HomeWidgets {
  /** Hands over what the widgets show, as JSON (`WidgetData`), and draws them again. */
  update(json: string): void;
  /** Asks the home screen to add a widget. False when it can't be asked; then the person adds it by hand. */
  pin(widget: WidgetName): boolean;
  /** Finds a QR code in a picture. Null when there is none. `dots` is as in `src/lib/qr.ts`. */
  readQr(uri: string): Promise<{ text: string; dots: string } | null>;
  /** Draws a QR code with its name as a PNG and returns where it is. */
  qrPicture(dots: string, name: string): Promise<string>;
  /** Full brightness while a QR code is on the screen. */
  bright(on: boolean): void;
}

export default requireOptionalNativeModule<HomeWidgets>("HomeWidgets");
