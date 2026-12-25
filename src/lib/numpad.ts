/** The sums behind the number pad: what a key does to the text so far, and what that text comes to. */
export const OPERATORS = ["÷", "×", "−", "+"] as const;
type Operator = (typeof OPERATORS)[number];
export const BACK = "back";

const MAX_WHOLE = 9; // an entry may not pass a billion
const isOperator = (c: string): c is Operator => (OPERATORS as readonly string[]).includes(c);

/** The text after a key. Keys that make no sense there are ignored. `signed` allows a minus at the start. */
export function press(text: string, key: string, signed = false): string {
  if (key === "00") return press(press(text, "0", signed), "0", signed);
  if (key === BACK) return text.slice(0, -1);
  const last = text.slice(-1);
  if (isOperator(key)) {
    if (text === "" || text === "−") return key === "−" && signed ? "−" : "";
    return (isOperator(last) ? text.slice(0, -1) : text) + key;
  }
  const number = text.match(/[\d.]*$/)![0];
  const before = text.slice(0, text.length - number.length);
  const [whole, decimals] = number.split(".");
  if (key === ".") return decimals === undefined ? `${before}${whole || "0"}.` : text;
  if (decimals !== undefined) return decimals.length < 2 ? text + key : text;
  if (whole === "0") return before + key;
  return whole.length < MAX_WHOLE ? text + key : text;
}

/** What the text comes to, × and ÷ first, to two decimals. null when it can't be worked out; an unfinished end is left off. */
export function total(text: string): number | null {
  const sum = text.replace(/[÷×−+]+$/, "");
  const parts = sum.replace(/^−/, "0−").split(/([÷×−+])/);
  let result = 0;
  let sign = 1;
  let product = Number(parts[0]);
  if (parts[0] === "" || Number.isNaN(product)) return null;
  for (let i = 1; i < parts.length; i += 2) {
    const n = Number(parts[i + 1]);
    if (parts[i] === "×") product *= n;
    else if (parts[i] === "÷") product /= n;
    else {
      result += sign * product;
      sign = parts[i] === "+" ? 1 : -1;
      product = n;
    }
  }
  result += sign * product;
  return Number.isFinite(result) ? Math.round(result * 100) / 100 : null;
}

/** Whether there is anything to add up. */
export const isSum = (text: string) => /[\d.][÷×−+]/.test(text);

/** "1200+80.5" as people read it: "1,200 + 80.5". */
export const readable = (text: string) =>
  text.replace(/\d+(\.\d*)?/g, (n) => { const [w, d] = n.split("."); return w.replace(/\B(?=(\d{3})+$)/g, ",") + (d === undefined ? "" : `.${d}`); })
    .replace(/(?!^)[÷×−+]/g, " $& ").trimEnd();

/** The field keeps plain numbers ("-12.5"); the pad writes a real minus. */
export const toPad = (value: string) => value.replace(/[,\s]/g, "").replace("-", "−");
