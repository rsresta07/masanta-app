/** Every color and size in one place. The colors are the web app's `globals.css`, converted to hex. */
import { useColorScheme } from "react-native";

const light = {
  background: "#edf6f0", foreground: "#19231d", card: "#ffffff", primary: "#1d6944", onPrimary: "#ffffff",
  secondary: "#e1eee5", onSecondary: "#1c3125", muted: "#ebf0ec", mutedText: "#56615a", destructive: "#b72d29",
  onDestructive: "#ffffff", warning: "#8f5816", loan: "#1c64b8", border: "#d9e0db", input: "#c8d0ca",
  chart1: "#257de0", chart2: "#f47230", chart3: "#00b894", overlay: "#00000055",
};
const dark: typeof light = {
  background: "#0f1411", foreground: "#e9eeea", card: "#1b221e", primary: "#71d29d", onPrimary: "#091a11",
  secondary: "#27312b", onSecondary: "#e9eeea", muted: "#2a312d", mutedText: "#a7b1aa", destructive: "#f97770",
  onDestructive: "#22100f", warning: "#efba64", loan: "#7db8f7", border: "#2b322e", input: "#3c4540",
  chart1: "#338ced", chart2: "#e76624", chart3: "#00a888", overlay: "#000000aa",
};

export type Colors = typeof light;
export type ColorName = keyof Colors;

/** The colors for the phone's current light or dark mode. */
export const useColors = (): Colors => (useColorScheme() === "dark" ? dark : light);

/** Adds transparency to a hex color: tint("#1d6944", 0.15). */
export const tint = (hex: string, alpha: number) => hex + Math.round(alpha * 255).toString(16).padStart(2, "0");

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20 };
export const radius = { input: 14, card: 24, sheet: 28, pill: 999 };
