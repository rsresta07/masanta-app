/**
 * QR codes for being paid. Kept as "dots": every module of the code, row by row, 1 for dark. That is sharp at any
 * size and a few KB, and no screenshot of a bank app has to be kept.
 */

/** Empty rows around the code. Scanners need them. */
export const QUIET = 4;

/** Modules along one side, or 0 when this is no QR code. */
export function qrSize(dots: string): number {
  const n = Math.sqrt(dots.length);
  return Number.isInteger(n) && n >= 21 && n <= 177 && (n - 21) % 4 === 0 && /^[01]+$/.test(dots) ? n : 0;
}

/** The dark parts as one SVG path, in units of one module, with the empty border included. */
export function qrPath(dots: string): string {
  const n = qrSize(dots);
  let out = "";
  for (let y = 0; y < n; y++) {
    for (const run of dots.slice(y * n, (y + 1) * n).matchAll(/1+/g)) out += `M${run.index + QUIET} ${y + QUIET}h${run[0].length}v1h-${run[0].length}z`;
  }
  return out;
}

/**
 * Whether a payment QR works only once. Bank QRs are a list of tag (2 digits), length (2 digits) and value; tag 01
 * is 11 for one that can be used again and 12 for one made for a single payment.
 */
export function isOneTime(text: string): boolean {
  if (!text.startsWith("000201")) return false;
  for (let i = 0; i + 4 <= text.length; ) {
    const length = Number(text.slice(i + 2, i + 4));
    if (!Number.isInteger(length)) return false;
    if (text.slice(i, i + 2) === "01") return text.slice(i + 4, i + 4 + length) === "12";
    i += 4 + length;
  }
  return false;
}
