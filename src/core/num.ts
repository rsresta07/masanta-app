/** Rounds half away from zero, like Go's math.Round, so results match the API to the paisa. */
export const round = (v: number) => (v < 0 ? -Math.round(-v) : Math.round(v)) || 0;
export const round2 = (v: number) => round(v * 100) / 100;
export const sum = (vals: readonly number[]) => vals.reduce((s, v) => s + v, 0);
export const mean = (vals: readonly number[]) => (vals.length ? sum(vals) / vals.length : 0);
/** The last k values. */
export const tail = <T>(vals: readonly T[], k: number) => vals.slice(Math.max(0, vals.length - k));
export function median(vals: readonly number[]): number {
  if (!vals.length) return 0;
  const s = [...vals].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
/** Trims and collapses spaces. */
export const clean = (s: string | null | undefined) => (s ?? "").trim().split(/\s+/).join(" ");
