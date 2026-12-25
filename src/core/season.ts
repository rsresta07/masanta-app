/** Dashain, Tihar and time of year. Port of `xlsx/season.go`. */
import { mean, median, tail } from "./num";

export const FESTIVE = 0.15; // from this share of festival days on, a month's spending is bent

/** What months around i usually cost: up to three ordinary months before it and two after. */
function ordinaryLevel(totals: number[], festive: number[], i: number): number {
  const near: number[] = [];
  for (let j = i - 1; j >= 0 && near.length < 3; j--) if (festive[j] < FESTIVE) near.push(totals[j]);
  const before = near.length;
  for (let j = i + 1; j < totals.length && near.length < before + 2; j++) if (festive[j] < FESTIVE) near.push(totals[j]);
  return median(near);
}

/** Lowers festival months to an ordinary level, so Dashain does not inflate the months after it. */
export function withoutFestivals(totals: number[], festive: number[]): number[] {
  return totals.map((v, i) => {
    if (festive[i] < FESTIVE) return v;
    const level = ordinaryLevel(totals, festive, i);
    return level > 0 ? Math.min(v, level) : v;
  });
}

/** How much of each category's festival spending is taken out, gifts and clothes first. */
export function festivalCuts(byKey: Map<string, number[]>, totals: number[], ordinary: number[], festive: number[]) {
  const cuts = new Map([...byKey.keys()].map((k) => [k, totals.map(() => 0)]));
  totals.forEach((total, i) => {
    const over = total - ordinary[i];
    if (over <= 0) return;
    let above = 0;
    for (const [k, vals] of byKey) {
      const c = Math.max(0, vals[i] - ordinaryLevel(vals, festive, i));
      cuts.get(k)![i] = c;
      above += c;
    }
    let part = 1;
    let rest = 0;
    if (above > over) part = over / above;
    else if (total > above) rest = (over - above) / (total - above);
    for (const [k, vals] of byKey) {
      const c = cuts.get(k)![i] * part;
      cuts.get(k)![i] = c + (vals[i] - c) * rest;
    }
  });
  return cuts;
}

/** Spending back then was on today's scale: student years say nothing about now. */
const comparable = (then: number, now: number) => then > 0 && now > 0 && then >= now * 0.5 && then <= now * 2;

/** What the coming festival days should add, learned from past seasons. No past season adds nothing. */
export function festivalExtra(totals: number[], festive: number[], share: number, now: number): number {
  if (share < FESTIVE) return 0;
  let sum = 0;
  let seasons = 0;
  for (let i = 0; i < totals.length; ) {
    if (festive[i] < FESTIVE) {
      i++;
      continue;
    }
    let extra = 0;
    let days = 0;
    let ok = true;
    for (; i < totals.length && festive[i] >= FESTIVE; i++) {
      const level = ordinaryLevel(totals, festive, i);
      if (!comparable(level, now)) {
        ok = false;
        continue;
      }
      extra += ((totals[i] - level) * now) / level;
      days += festive[i];
    }
    if (ok && days >= 0.5) {
      sum += Math.max(0, extra / days);
      seasons++;
    }
  }
  return seasons ? (share * sum) / (seasons + 1) : 0;
}

/** A category that stood out the same way in this month of both last years. 0 means no adjustment. */
export function seasonalFactor(vals: number[], totals: number[], years: [number, number], now: number): number {
  let sum = 0;
  let side = 0;
  for (const i of years) {
    if (i < 3) return 0;
    const usual = mean(tail(vals.slice(0, i), 6));
    if (usual <= 0 || !comparable(mean(tail(totals.slice(0, i), 6)), now)) return 0;
    const ratio = vals[i] / usual;
    const dir = ratio >= 1.25 ? 1 : ratio <= 0.75 ? -1 : 0;
    if (dir === 0 || (side !== 0 && dir !== side)) return 0;
    side = dir;
    sum += Math.max(0.5, Math.min(2, ratio));
  }
  return 1 + 0.5 * (sum / 2 - 1);
}
