/** Small forecasting methods. Port of `xlsx/forecast.go`; every list is oldest first. */
import { mean, median, round2, sum, tail } from "./num";
import { festivalExtra, withoutFestivals } from "./season";

export const USUAL = 6; // "usual" means the last half year
const DECAY = 0.65;
const MIN_TRAIN = 3;
const BACKTEST_STEPS = 10;

export interface Forecaster {
  name: string;
  run: (vals: number[]) => number;
}

/** Pulls one-off spikes (over 2.5x the median) most of the way back. */
function winsorize(vals: number[]): number[] {
  const nz = vals.filter((v) => v > 0);
  const med = median(nz);
  if (nz.length < 3 || med <= 0) return [...vals];
  const limit = med * 2.5;
  return vals.map((v) => (v > limit ? limit + (v - limit) * 0.35 : v));
}

/** Weighted average: recent months count more. */
function ewma(vals: number[]): number {
  let total = 0;
  let weights = 0;
  winsorize(vals).forEach((v, i) => {
    const w = DECAY ** (vals.length - 1 - i);
    total += v * w;
    weights += w;
  });
  return weights ? total / weights : 0;
}

function trend(vals: number[]): number {
  const t = tail(winsorize(vals), 6);
  const n = t.length;
  if (n < 3) return ewma(vals);
  const sy = sum(t);
  const sx = (n * (n - 1)) / 2;
  const sxx = t.reduce((s, _, i) => s + i * i, 0);
  const sxy = t.reduce((s, v, i) => s + i * v, 0);
  const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx);
  return Math.max(0, sy / n + slope * ((n - 1) / 2) + slope * 0.5);
}

/** For things that show up only some months: the chance it does, times what it costs then. */
function occasional(vals: number[]): number {
  const t = tail(vals, 8);
  const nz = t.filter((v) => v > 0);
  return nz.length ? (nz.length / t.length) * median(nz) : 0;
}

const METHODS: Forecaster[] = [
  { name: "recent average", run: ewma },
  { name: "steady median", run: (v) => median(tail(v, 6)) },
  { name: "last month", run: (v) => v[v.length - 1] },
  { name: "trend", run: trend },
  { name: "occasional", run: occasional },
];

/** How far off each past month would have been, seeing only the months before it. */
function pastMisses(vals: number[], f: Forecaster): number[] {
  const out: number[] = [];
  for (let t = MIN_TRAIN; t < vals.length; t++) out.push(vals[t] - f.run(vals.slice(0, t)));
  return out;
}

/** The method that would have missed least on this category's own history. */
export function chooseForecaster(vals: number[]): Forecaster {
  if (vals.length - MIN_TRAIN < 2) {
    return vals.filter((v) => v > 0).length / vals.length < 0.5 ? METHODS[4] : METHODS[0];
  }
  const miss = (f: Forecaster) => mean(pastMisses(vals, f).map(Math.abs));
  let best = METHODS[0];
  let bestMiss = miss(best);
  for (const f of METHODS.slice(1)) {
    const m = miss(f);
    if (m < bestMiss * 0.9) [best, bestMiss] = [f, m];
  }
  return best;
}

export function forecastRange(vals: number[], f: Forecaster, pred: number) {
  const misses = pastMisses(vals, f);
  const known = misses.length >= 2;
  const spread = known ? Math.sqrt(mean(misses.map((e) => e * e))) : pred * 0.35;
  const rel = spread / Math.max(pred, 1);
  const confidence: "high" | "medium" | "low" =
    vals.length < 3 || !known ? "low" : rel <= 0.15 && vals.length >= 5 ? "high" : rel <= 0.4 ? "medium" : "low";
  return { low: Math.max(0, pred - 1.28 * spread), high: pred + 1.28 * spread, confidence };
}

/** A whole month: the six-month average with festivals at their ordinary level, plus the festival extra. */
export function totalForecast(totals: number[], festive: number[], share: number) {
  const level = mean(tail(withoutFestivals(totals, festive), USUAL));
  return { level, extra: festivalExtra(totals, festive, share, level) };
}

/** Replays the forecast on past months to learn how close it usually lands. */
/** `older`: also what it would have said for months before the ones that are judged. */
export function backtest(totals: number[], festive: number[], older = false) {
  const replay = new Map<number, number>();
  const n = totals.length;
  const first = Math.max(MIN_TRAIN, n - BACKTEST_STEPS);
  const none = { accuracy: null as number | null, spread: 0, replay };
  if (n - first < 2) return none;
  let pct = 0;
  let squares = 0;
  let steps = 0;
  for (let t = older ? MIN_TRAIN : first; t < n; t++) {
    const { level, extra } = totalForecast(totals.slice(0, t), festive.slice(0, t), festive[t]);
    const miss = level + extra - totals[t];
    replay.set(t, level + extra);
    if (t < first) continue;
    if (totals[t] > 0) {
      pct += Math.abs(miss) / totals[t];
      steps++;
    }
    squares += miss * miss;
  }
  if (!steps) return none;
  const accuracy = Math.max(0, Math.min(100, round2(100 * (1 - pct / steps))));
  return { accuracy, spread: Math.sqrt(squares / (n - first)), replay };
}
