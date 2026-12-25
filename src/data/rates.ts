/** Exchange rates: NPR per one unit. Only needed for accounts in another currency, and the only thing the app ever fetches. */
import { localISO } from "../core/bs";
import { BASE_CURRENCY, type Rates } from "../lib/currency";
import { UserError, type Db } from "./db";
import { getSetting, setSetting } from "./schema";

export function getRates(db: Db): Rates {
  const out: Rates = { [BASE_CURRENCY]: 1 };
  for (const r of db.all<{ currency: string; npr: number }>(`SELECT currency, npr FROM rates`)) out[r.currency] = r.npr;
  return out;
}
export const ratesDate = (db: Db) => getSetting(db, "rates-date");

type NrbDay = { date: string; rates: { currency: { iso3: string; unit: number | string }; buy: string; sell: string }[] };

async function fromNRB(now: Date): Promise<Rates> {
  const from = localISO(new Date(now.getTime() - 6 * 86_400_000));
  const res = await fetch(`https://www.nrb.org.np/api/forex/v1/rates?page=1&per_page=7&from=${from}&to=${localISO(now)}`);
  const days = ((await res.json()) as { data: { payload: NrbDay[] } }).data.payload.filter((d) => d.rates.length);
  const newest = days.sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  const out: Rates = {};
  for (const r of newest?.rates ?? []) {
    const v = (Number(r.buy) + Number(r.sell)) / 2 / Number(r.currency.unit); // quoted per 100 INR, 10 JPY...
    if (v > 0 && Number.isFinite(v)) out[r.currency.iso3.toUpperCase()] = v;
  }
  return out;
}

async function fromFallback(): Promise<Rates> {
  const res = await fetch("https://open.er-api.com/v6/latest/NPR");
  const { rates } = (await res.json()) as { rates: Record<string, number> };
  return Object.fromEntries(Object.entries(rates).filter(([c, v]) => v > 0 && c !== BASE_CURRENCY).map(([c, v]) => [c, 1 / v]));
}

/** Asks Nepal Rastra Bank, then a general service. Nothing about the person is sent. */
export async function refreshRates(db: Db, now: Date) {
  let rates: Rates = {};
  for (const source of [() => fromNRB(now), fromFallback]) {
    rates = await source().catch(() => ({}));
    if (Object.keys(rates).length) break;
  }
  if (!Object.keys(rates).length) throw new UserError("Could not get the rates. Check your internet connection.");
  db.tx(() => {
    for (const [c, v] of Object.entries(rates)) db.run(`INSERT INTO rates (currency, npr) VALUES (?, ?) ON CONFLICT (currency) DO UPDATE SET npr = excluded.npr`, c, v);
    setSetting(db, "rates-date", localISO(now));
  });
}
