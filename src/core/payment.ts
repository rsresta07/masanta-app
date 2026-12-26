/**
 * Reads what a bank or wallet wrote about a payment: how much, in or out, and with whom.
 * What is not clear stays empty for the person to fill in: a wrong amount is worse than none.
 */
export interface Payment {
  /** Null when there is none, or when several could be meant. */
  amount: number | null;
  direction: "in" | "out" | "";
  /** The shop or person, or "" when the message does not say. */
  name: string;
}

/** Login codes, and payments that did not happen. The Kotlin side drops codes too, before they are stored. */
const NOT_PAID = /\b(otp|one[- ]?time|verification code|passcode|pin code|failed|declined|unsuccessful|could not be|insufficient)\b/i;
const NUMBER = String.raw`\d[\d,]*(?:\.\d{1,2})?`;
const MONEY = new RegExp(String.raw`(?:\b(?:NPR|NRS?|RS)(?![a-z])\.?|रु\.?|रू\.?)\s*(${NUMBER})|\b(${NUMBER})\s*(?:NPR|rupees)\b`, "gi");
/** Words before an amount that say it is not the payment itself. */
const OTHER_AMOUNT = /\b(bal|balance|available|avl|avail|limit|charges?|fees?|cashback|reward|bonus|commission|tax|vat|discount|save|upto|up to|minimum)\b[^.;\n]{0,20}$/i;
/** The same, right after the amount: "Rs. 5 cashback". */
const OTHER_AFTER = /^\s*(?:as |is your |service )?(balance|cashback|charge|fee|reward|bonus|off|discount)\b/i;

const TO_ME = /\b(sent|paid|transferred|transfered) (?:to )?you\b|\b(?:into|to) your (?:a\/?c|account|wallet)/i;
const IN = /\b(credited|received|deposited|refund(?:ed)?|reversed|loaded|added)\b/i;
const OUT = /\b(debited|withdrawn|withdrew|withdrawal|paid|sent|spent|purchased?|deducted|transferred|transfered)\b/i;
/** Weaker: "Payment of Rs. 100 to X". Only when nothing clearer is there. */
const WEAK_OUT = /\b(payment|transfer|transaction|bought|top ?up|recharge)\b/i;

function directionOf(text: string): Payment["direction"] {
  const own = TO_ME.exec(text)?.index ?? Infinity;
  const [i, o] = [IN.exec(text)?.index ?? Infinity, OUT.exec(text)?.index ?? Infinity];
  // "Your account is debited and credited to Ram": the first word is about the person's own account.
  if (own < Infinity && !/\bdebited\b/i.test(text)) return "in";
  if (i !== o) return i < o ? "in" : "out";
  return WEAK_OUT.test(text) ? "out" : "";
}

function amountOf(text: string): number | null {
  const found = new Set<number>();
  for (const m of text.matchAll(MONEY)) {
    if (OTHER_AMOUNT.test(text.slice(0, m.index)) || OTHER_AFTER.test(text.slice(m.index + m[0].length))) continue;
    const v = Number((m[1] ?? m[2]).replace(/,/g, ""));
    if (v > 0) found.add(v);
  }
  return found.size === 1 ? [...found][0] : null;
}

const STOP = /\s+(?:on|dated|via|using|from|to|for|is|has|have|was|at|with|through|in|of|by|ref|txn|remarks?|successful(?:ly)?|npr|nrs|rs)\b.*$|\s*[;,:(\n!|].*$|\s+-\s.*$|\s*\d{2,4}[-/.]\d.*$/is;
const NO_NAME = /^(?:you|your|the|a\/?c|ac|account|acc|wallet|bank account|npr|nrs|rs|x+\d*|[#*\d]+.*)\b|^[#*\d]/i;

function nameOf(text: string, direction: Payment["direction"]): string {
  const words = direction === "in" ? "from|by" : "to|at|towards|for";
  for (const m of text.matchAll(new RegExp(String.raw`\b(?:${words})\s+([^\n]{2,80})`, "gi"))) {
    // A full stop ends the name, but not in "Pvt. Ltd."
    const name = m[1].replace(/(?<!\b(?:pvt|ltd|co|mr|mrs|ms|dr|st))\.(?:\s.*|$)/is, "").replace(STOP, "").trim();
    if (name.length >= 2 && !NO_NAME.test(name)) return name.slice(0, 40).trim();
  }
  // "Ram Thapa has sent you Rs. 500"
  const who = direction === "in" ? /^([A-Z][\w. ]{1,38}?) (?:has |have )?(?:sent|paid|transferred)\b/.exec(text)?.[1] : undefined;
  return who && !NO_NAME.test(who) ? who.trim() : remarkOf(text);
}

/** "Remarks:CIPS//ACCOUNTFT:Hari Example/Sal": the codes are in capitals or hold digits, the name does not. */
function remarkOf(text: string): string {
  const parts = /\bremarks?\s*[:-]\s*([^\n]+)/i.exec(text)?.[1].split(/[/:|,;]+/) ?? [];
  return parts.map((p) => p.replace(/\s+-.*$/, "").replace(/\.$/, "").trim()).find((p) => p.length >= 3 && /[a-z]/.test(p) && !/\d/.test(p) && !NO_NAME.test(p))?.slice(0, 40).trim() ?? "";
}

/** Null when the message is not about a payment at all, so it is not kept. */
export function readPayment(text: string): Payment | null {
  const t = text.replace(/\u00a0/g, " ").trim();
  if (NOT_PAID.test(t) || !new RegExp(MONEY.source, "i").test(t)) return null;
  const direction = directionOf(t);
  if (!direction) return null; // an offer or a balance
  const amount = amountOf(t);
  return { amount, direction, name: amount === null ? "" : nameOf(t, direction) };
}
