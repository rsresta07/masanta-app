/**
 * Reads a Cashew backup (Cashew: Settings, Export: a plain SQLite file) and rebuilds Nepali months from
 * it. Port of `cashew/` in budget-predictor-api. Nothing here writes anywhere.
 */
import { UserError, type Db } from "../data/db";
import { localDay, monthOfDay, monthRange, toISO } from "./bs";
import { clean, round2, sum } from "./num";
import type { AccountBalance, EntryKind, Frequency } from "./types";

export const NOT_CASHEW =
  "This is not a Cashew backup. In Cashew open Settings, then Export, and choose the data file (.sql or .sqlite).";

const HOME = "NPR";
const CORRECTION = "0"; // Cashew's "Balance Correction": transfers and manual fixes
// Cashew's TransactionSpecialType
const SUBSCRIPTION = 1;
const REPETITIVE = 2;
const LENT = 3;
const BORROWED = 4;
const LOOSE_GAP = 12 * 3600; // seconds between the two halves of a transfer without a link

export interface Row {
  name: string;
  amount: number;
}
export interface CashewMonth {
  month: number;
  start: number;
  incomes: Row[];
  expenses: Row[];
  deposits: Row[];
  accounts: AccountBalance[];
  budget: number;
  /** Lent minus borrowed and still open. */
  lent: number;
}
export interface CashewTxn {
  kind: EntryKind;
  id: string;
  name: string;
  category: string;
  account: string;
  note: string;
  toAccount: string;
  /** The goal that paid for it, or that an income went to. */
  goal: string;
  /** Money moved into a goal; below 0 it came out. */
  saving: boolean;
  /** Only listed: a settled loan or a corrected balance changes no total. */
  counted: boolean;
  amount: number;
  day: number;
}
export interface CashewLook {
  name: string;
  icon: string;
  color: string;
  saving: boolean;
}
export interface CashewGoal {
  name: string;
  target: number;
  collected: number;
  end: string;
  moves: Map<number, number>;
  /** NPR of it in each account. */
  places: { account: string; amount: number }[];
}
export interface CashewRule {
  name: string;
  income: boolean;
  amount: number;
  frequency: Frequency;
  nextDay: number;
}
export interface CashewResult {
  months: CashewMonth[];
  transactions: CashewTxn[];
  looks: CashewLook[];
  goals: CashewGoal[];
  recurring: CashewRule[];
  limits: Row[];
  budget: number;
  first: number;
  last: number;
  transfers: number;
  unpaid: number;
  loans: number;
  noRate: string[];
  /** Accounts that look used only for saving. */
  savingsAccounts: string[];
}

interface RawTxn {
  id: string; name: string; note: string; cat: string; sub: string; wallet: string; goal: string; loan: string; pair: string;
  amount: number; date: number; income: number; paid: number; skipped: number; type: number; every: number; unit: number; end: number;
}
interface RawCategory {
  id: string; name: string; income: number; color: string; icon: string; emoji: string;
}
interface RawWallet {
  id: string; name: string; currency: string;
}

/** Selects columns by "alias: [column, default]"; a column an older Cashew lacks becomes its default. */
function select<T>(db: Db, table: string, want: Record<string, [column: string, fallback: string]>): T[] {
  const have = new Set(db.all<{ name: string }>(`SELECT name FROM pragma_table_info('${table}')`).map((c) => c.name));
  if (!have.size) return [];
  const cols = Object.entries(want).map(([as, [col, def]]) => (have.has(col) ? `COALESCE("${col}", ${def}) AS "${as}"` : `${def} AS "${as}"`));
  return db.all<T>(`SELECT ${cols.join(", ")} FROM "${table}"`);
}

function parseJSON(raw: string | undefined): unknown {
  try {
    return JSON.parse(raw ?? "");
  } catch {
    return null;
  }
}

function frequency(every: number, unit: number): Frequency | null {
  if (unit === 2 && every === 1) return "weekly";
  if (unit === 3 && every === 1) return "monthly";
  if (unit === 3 && every === 3) return "quarterly";
  if ((unit === 3 && every === 12) || (unit === 4 && every === 1)) return "yearly";
  return null;
}

// Cashew stores picture file names; each becomes an emoji. The first match wins.
const EMOJI: [string, string][] = [
  ["fast-food", "🍔"], ["bubble-tea", "🧋"], ["coffee", "☕"], ["cutlery", "🍽️"], ["organic-food", "🥬"], ["sandwich", "🥪"],
  ["candy", "🍬"], ["popcorn", "🍿"], ["shopping", "🛍️"], ["tram", "🚋"], ["motor-bike", "🏍️"], ["flat-tire", "🚌"],
  ["plane", "✈️"], ["cash-bill", "💵"], ["paper-bill", "🧾"], ["bills", "🧾"], ["bill", "🧾"], ["gift", "🎁"],
  ["flower", "💅"], ["briefcase", "💼"], ["money-bag", "💰"], ["dollar-coin", "🪙"], ["coin", "🪙"], ["bank", "🏦"],
  ["healthcare", "🩺"], ["graduation", "🎓"], ["open-book", "📖"], ["book", "📖"], ["investment", "📈"], ["decrease", "📉"],
  ["smartphone", "📱"], ["exchange", "🔁"], ["charts", "📊"], ["image", "🌐"], ["car", "🚗"], ["fuel", "⛽"], ["gas", "⛽"],
  ["house", "🏠"], ["home", "🏠"], ["sport", "🏅"], ["music", "🎵"], ["movie", "🎬"], ["dog", "🐶"], ["cat", "🐱"], ["baby", "🍼"],
];
function emojiFor(c: RawCategory | undefined): string {
  if (!c) return "";
  const own = c.emoji.trim();
  if (own && [...own].length <= 8) return own;
  const file = c.icon.toLowerCase();
  return EMOJI.find(([part]) => file.includes(part))?.[1] ?? "";
}
/** Flutter's "0xffRRGGBB" becomes "#rrggbb". */
const hexColor = (s: string | undefined) => /^0x[0-9a-f]{2}([0-9a-f]{6})$/.exec((s ?? "").trim().toLowerCase())?.[1] ?? "";

const bump = <K>(m: Map<K, number>, k: K, v: number) => m.set(k, (m.get(k) ?? 0) + v);
const rowsOf = (m: Map<string, number>): Row[] =>
  [...m]
    .map(([name, v]) => ({ name, amount: round2(v) }))
    .filter((r) => r.amount > 0)
    .sort((a, b) => b.amount - a.amount || (a.name < b.name ? -1 : 1));

/**
 * Turns the transaction list into Nepali months:
 *  - transfers and balance corrections are neither income nor spending;
 *  - money lent or borrowed is not spending: open loans are their own line, settled ones only listed;
 *  - what a goal paid for is spending, and the same amount comes out of the goal;
 *  - goal money still sits in a bank account in Cashew but is counted separately here, so it is taken out
 *    of the account balances;
 *  - an account that looks used only for saving (see savingsWallets) is suggested as savings;
 *  - a month's start is worked back from its real closing balance, so "left" is the money really there.
 */
export function readCashew(db: Db, now: Date): CashewResult {
  for (const t of ["wallets", "categories", "transactions"]) {
    if (!db.get(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`, t)) throw new UserError(NOT_CASHEW);
  }
  const wallets = select<RawWallet>(db, "wallets", { id: ["wallet_pk", "''"], name: ["name", "''"], currency: ["currency", "''"] }).map((w) => ({
    ...w, name: clean(w.name), currency: w.currency.trim().toUpperCase(),
  }));
  const walletById = new Map(wallets.map((w) => [w.id, w]));
  const categories = new Map(
    select<RawCategory>(db, "categories", {
      id: ["category_pk", "''"], name: ["name", "''"], income: ["income", "0"], color: ["colour", "''"], icon: ["icon_name", "''"], emoji: ["emoji_icon_name", "''"],
    }).map((c) => [c.id, { ...c, name: clean(c.name) }]),
  );
  const txns = select<RawTxn>(db, "transactions", {
    id: ["transaction_pk", "''"], name: ["name", "''"], note: ["note", "''"], cat: ["category_fk", "''"], sub: ["sub_category_fk", "''"],
    wallet: ["wallet_fk", "''"], goal: ["objective_fk", "''"], loan: ["objective_loan_fk", "''"], pair: ["paired_transaction_fk", "''"], amount: ["amount", "0"], date: ["date_created", "0"],
    income: ["income", "0"], paid: ["paid", "0"], skipped: ["skip_paid", "0"], type: ["type", "-1"], every: ["period_length", "0"], unit: ["reoccurrence", "0"], end: ["end_date", "0"],
  });

  // Cashew keeps its last exchange rates; without them only accounts in NPR convert.
  const perUSD = new Map<string, number>();
  if (db.get(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'app_settings'`)) {
    const raw = db.get<{ s: string }>(`SELECT settings_j_s_o_n AS s FROM app_settings LIMIT 1`)?.s;
    const rates = (parseJSON(raw) as { cachedCurrencyExchange?: Record<string, unknown> } | null)?.cachedCurrencyExchange ?? {};
    for (const [k, v] of Object.entries(rates)) if (typeof v === "number" && v > 0) perUSD.set(k.toUpperCase(), v);
  }
  const rate = (currency: string): number | null => {
    if (!currency || currency === HOME) return 1;
    const npr = perUSD.get(HOME);
    const other = perUSD.get(currency);
    return npr && other ? npr / other : null;
  };
  const currencyOf = (wallet: string) => walletById.get(wallet)?.currency ?? HOME;
  const rateOf = (wallet: string) => rate(currencyOf(wallet));

  // The sub-category when there is one: "Tea" says more than "Dining".
  const categoryName = (t: RawTxn) => (t.sub && categories.get(t.sub)?.name) || categories.get(t.cat)?.name || "Other";
  const look = (t: RawTxn) => {
    const main = categories.get(t.cat);
    const sub = (t.sub && categories.get(t.sub)?.name && categories.get(t.sub)) || main;
    const hex = hexColor(sub?.color) || hexColor(main?.color);
    return { icon: emojiFor(sub) || emojiFor(main), color: hex && `#${hex}` };
  };
  const nowSec = now.getTime() / 1000;
  const today = localDay(now);
  const dayOf = (sec: number) => localDay(new Date(sec * 1000));

  // --- subscriptions and repeating payments: the next one is stored as an unpaid transaction ---
  const ruleKey = (t: RawTxn) => `${categoryName(t)}\n${clean(t.name).toLowerCase()}`;
  const pending = new Map<string, RawTxn>();
  for (const t of txns) {
    if (t.paid || t.skipped || (t.type !== SUBSCRIPTION && t.type !== REPETITIVE) || t.cat === CORRECTION || !clean(t.name)) continue;
    if (!frequency(t.every, t.unit) || (t.end > 0 && t.end < nowSec)) continue;
    const cur = pending.get(ruleKey(t));
    if (!cur || t.date < cur.date) pending.set(ruleKey(t), t);
  }
  const yearAgo = new Date(now);
  yearAgo.setFullYear(now.getFullYear() - 1);
  const recurring: CashewRule[] = [];
  const ruleName = new Map<string, string>();
  for (const [k, t] of pending) {
    const fx = rateOf(t.wallet);
    if (fx === null || t.amount === 0) continue;
    // If the category holds nothing but this payment, the category name serves. Otherwise the payment gets
    // its own line, in past months too, so the forecast does not count it twice.
    const only = !txns.some(
      (o) => o.paid && o.cat !== CORRECTION && o.date >= yearAgo.getTime() / 1000 && categoryName(o) === categoryName(t) && clean(o.name).toLowerCase() !== clean(t.name).toLowerCase(),
    );
    const name = !t.income && only ? categoryName(t) : clean(t.name);
    ruleName.set(k, name);
    recurring.push({ name, income: !!t.income, amount: round2(Math.abs(t.amount) * fx), frequency: frequency(t.every, t.unit)!, nextDay: dayOf(t.date) });
  }
  recurring.sort((a, b) => (a.name < b.name ? -1 : 1));

  // --- savings goals ---
  const goals = new Map<string, CashewGoal>();
  const loanNames = new Map<string, string>();
  for (const g of select<{ id: string; name: string; amount: number; end: number; wallet: string; archived: number; income: number; type: number }>(db, "objectives", {
    id: ["objective_pk", "''"], name: ["name", "''"], amount: ["amount", "0"], end: ["end_date", "0"], wallet: ["wallet_fk", "''"], archived: ["archived", "0"], income: ["income", "0"], type: ["type", "0"],
  })) {
    if (g.type !== 0) loanNames.set(g.id, clean(g.name) || "Loan");
    if (g.type !== 0 || !g.income || g.archived || !clean(g.name)) continue;
    goals.set(g.id, { name: clean(g.name), target: round2(g.amount * (rateOf(g.wallet) ?? 1)), collected: 0, end: g.end > 0 ? toISO(dayOf(g.end)) : "", moves: new Map(), places: [] });
  }

  const saving = savingsWallets(txns.filter((t) => t.paid && t.date > 0 && !goals.has(t.goal) && monthOfDay(dayOf(t.date)) <= monthOfDay(today)), categories);

  const res: CashewResult = {
    months: [], transactions: [], looks: [], goals: [], recurring, limits: [], budget: 0, first: 0, last: 0, transfers: 0, unpaid: 0, loans: 0, noRate: [],
    savingsAccounts: wallets.filter((w) => w.name && saving.has(w.id)).map((w) => w.name),
  };
  const looked = new Set<string>();
  const addLook = (l: CashewLook) => {
    if (looked.has(l.name)) return;
    looked.add(l.name);
    res.looks.push(l);
  };
  const accountOf = (t: RawTxn | undefined) => (t && walletById.get(t.wallet)?.name) ?? "";
  const list = (t: RawTxn, x: Pick<CashewTxn, "kind" | "name" | "amount"> & Partial<CashewTxn>) =>
    res.transactions.push({ id: t.id, category: "", account: accountOf(t), toAccount: "", note: t.note.trim(), goal: "", saving: false, counted: true, day: dayOf(t.date), ...x, amount: round2(x.amount) });
  // A transfer is stored as two corrections; only the one that takes the money out names the other.
  const byId = new Map(txns.map((t) => [t.id, t]));
  const partner = new Map<string, RawTxn>();
  for (const t of txns) {
    const other = byId.get(t.pair);
    if (!other || !t.paid || !other.paid || t.cat !== CORRECTION || other.cat !== CORRECTION) continue;
    partner.set(t.id, other);
    partner.set(other.id, t);
  }
  // Others were typed as two corrections without a link: the same amount out of one account and into another.
  const loose = txns.filter((t) => t.cat === CORRECTION && t.paid && t.amount && t.date > 0 && !partner.has(t.id));
  const matches = loose
    .filter((t) => t.amount < 0)
    .flatMap((out) => loose.filter((t) => Math.abs(t.amount + out.amount) < 0.005 && t.wallet !== out.wallet && currencyOf(t.wallet) === currencyOf(out.wallet)).map((into) => ({ out, into, gap: Math.abs(out.date - into.date) })))
    .filter((x) => x.gap <= LOOSE_GAP)
    .sort((a, b) => a.gap - b.gap || (a.out.id < b.out.id ? -1 : 1));
  for (const { out, into } of matches) {
    if (partner.has(out.id) || partner.has(into.id)) continue;
    partner.set(out.id, into);
    partner.set(into.id, out);
  }
  /** Transfers and corrected balances: listed, so nothing in Cashew is missing here. */
  const recordMove = (t: RawTxn, npr: number, goal: CashewGoal | undefined) => {
    const other = partner.get(t.id);
    if (goal) {
      // Into a goal from the account at the other end, or out of it to there.
      if (round2(npr)) list(t, { kind: "expense", saving: true, name: clean(t.name) || goal.name, category: goal.name, amount: npr, account: other && !goals.has(other.goal) ? accountOf(other) : "" });
      addLook({ name: goal.name, icon: "🎯", color: "", saving: true });
    } else if (other) {
      if (t.amount < 0 && !goals.has(other.goal)) list(t, { kind: "transfer", name: "Transfer", amount: -t.amount, toAccount: accountOf(other) });
    } else if (round2(npr)) {
      list(t, { kind: "transfer", name: clean(t.name) || "Balance corrected", amount: Math.abs(npr), counted: false, ...(npr > 0 ? { account: "", toAccount: accountOf(t) } : {}) });
    }
  };
  // Loans paid back in parts, by id. The first payment says which way the money went.
  const longLoans = new Map<string, { person: string; lent: boolean }>();
  for (const t of txns.filter((x) => x.loan && x.amount).sort((a, b) => a.date - b.date)) {
    if (loanNames.has(t.loan) && !longLoans.has(t.loan)) longLoans.set(t.loan, { person: loanNames.get(t.loan)!, lent: t.amount < 0 });
  }
  const recordLoan = (t: RawTxn, fx: number) => {
    const npr = t.amount * fx;
    const long = longLoans.get(t.loan);
    const person = long?.person ?? (clean(t.name).replace(/\s+(lent|lend|loan|borrow|borrowed)$/i, "") || categoryName(t));
    const lent = long?.lent ?? t.type === LENT;
    if (round2(npr)) list(t, { kind: lent ? "lent" : "borrowed", name: person, amount: lent ? -npr : npr, goal: goals.get(t.goal)?.name ?? "", counted: !!t.paid });
  };
  const record = (t: RawTxn, category: string, income: boolean, npr: number) => {
    if (round2(npr) === 0) return;
    list(t, { kind: income ? "income" : "expense", name: clean(t.name) || category, category, amount: npr, goal: goals.get(t.goal)?.name ?? "" });
    addLook({ name: category, ...look(t), saving: false });
  };

  // --- every paid transaction goes into its month ---
  const newMonth = () => ({
    income: new Map<string, number>(), spend: new Map<string, number>(), refunds: new Map<string, number>(),
    wallet: new Map<string, number>(), goalWallet: new Map<string, Map<string, number>>(), lent: 0,
  });
  const byMonth = new Map<number, ReturnType<typeof newMonth>>();
  const noRate = new Set<string>();
  const current = monthOfDay(today);
  let first = Infinity;
  let last = -Infinity;
  for (const t of txns) {
    const loan = t.type === LENT || t.type === BORROWED;
    if (loan) res.loans++;
    if (!t.paid || t.date <= 0) {
      if (!loan) res.unpaid++;
      // For a loan "not paid" means settled: out and back cancels, so it is only listed.
      else if (t.date > 0 && dayOf(t.date) <= today && rateOf(t.wallet) !== null) recordLoan(t, rateOf(t.wallet)!);
      continue;
    }
    const day = dayOf(t.date);
    const m = monthOfDay(day);
    if (m > current) {
      res.unpaid++;
      continue;
    }
    const fx = rateOf(t.wallet);
    if (fx === null) {
      noRate.add(currencyOf(t.wallet));
      continue;
    }
    if (!byMonth.has(m)) byMonth.set(m, newMonth());
    const a = byMonth.get(m)!;
    first = Math.min(first, day);
    last = Math.max(last, day);
    bump(a.wallet, t.wallet, t.amount);
    const npr = t.amount * fx;
    const goal = goals.get(t.goal);
    if (goal) {
      if (!a.goalWallet.has(t.goal)) a.goalWallet.set(t.goal, new Map());
      bump(a.goalWallet.get(t.goal)!, t.wallet, t.amount);
      bump(goal.moves, m, npr);
      goal.collected += npr;
    }
    if (loan || t.loan) {
      if (!loan) res.loans++;
      a.lent -= npr;
      recordLoan(t, fx);
      continue;
    }
    if (t.cat === CORRECTION) {
      res.transfers++;
      recordMove(t, npr, goal);
      continue;
    }
    const name = ruleName.get(ruleKey(t)) ?? categoryName(t);
    if (!t.income || npr < 0) {
      bump(a.spend, name, -npr);
      record(t, name, false, -npr);
    } else if (categories.get(t.cat)?.income) {
      bump(a.income, name, npr);
      record(t, name, true, npr);
    } else {
      bump(a.refunds, name, npr); // money back in a spending category
      record(t, name, false, -npr);
    }
  }
  res.noRate = [...noRate].sort();
  if (!byMonth.size) return res;
  res.first = first;
  res.last = last;

  // --- the largest budget that covers everything and repeats monthly ---
  const limitRows = select<{ cat: string; budget: string; amount: number }>(db, "category_budget_limits", { cat: ["category_fk", "''"], budget: ["budget_fk", "''"], amount: ["amount", "0"] });
  let budget: { id: string; amount: number; startDay: number; fx: number } | null = null;
  for (const b of select<{ id: string; amount: number; start: number; every: number; unit: number; wallet: string; income: number; archived: number; added: number; only: string }>(db, "budgets", {
    id: ["budget_pk", "''"], amount: ["amount", "0"], start: ["start_date", "0"], every: ["period_length", "0"], unit: ["reoccurrence", "0"], wallet: ["wallet_fk", "''"],
    income: ["income", "0"], archived: ["archived", "0"], added: ["added_transactions_only", "0"], only: ["category_fks", "''"],
  })) {
    const picked = parseJSON(b.only);
    const fx = rateOf(b.wallet);
    if (b.income || b.archived || b.added || (Array.isArray(picked) && picked.length) || b.amount <= 0 || fx === null || frequency(b.every, b.unit) !== "monthly") continue;
    if (!budget || b.amount * fx > budget.amount) budget = { id: b.id, amount: b.amount * fx, startDay: b.start > 0 ? dayOf(b.start) : 0, fx };
  }
  if (budget) {
    res.budget = budget.amount;
    const limits = new Map<string, number>();
    for (const l of limitRows) {
      const name = categories.get(l.cat)?.name;
      if (l.budget === budget.id && name && l.amount > 0) bump(limits, name, l.amount * budget.fx);
    }
    res.limits = rowsOf(limits);
  }

  // --- walk the months in order, keeping running balances ---
  const balance = new Map<string, number>();
  const goalBalance = new Map<string, Map<string, number>>();
  for (let m = monthOfDay(first); m <= monthOfDay(last); m++) {
    const out: CashewMonth = { month: m, start: 0, incomes: [], expenses: [], deposits: [], accounts: [], budget: 0, lent: round2(byMonth.get(m)?.lent ?? 0) };
    const a = byMonth.get(m);
    if (a) {
      for (const [w, v] of a.wallet) bump(balance, w, v);
      for (const [g, ws] of a.goalWallet) {
        if (!goalBalance.has(g)) goalBalance.set(g, new Map());
        for (const [w, v] of ws) bump(goalBalance.get(g)!, w, v);
      }
      for (const [c, v] of a.refunds) {
        const left = (a.spend.get(c) ?? 0) - v;
        a.spend.set(c, Math.max(0, left));
        if (left < 0) bump(a.income, "Refunds", -left);
      }
      out.incomes = rowsOf(a.income);
      out.expenses = rowsOf(a.spend);
      const deposits = new Map<string, number>();
      for (const id of a.goalWallet.keys()) {
        const g = goals.get(id)!;
        const move = g.moves.get(m) ?? 0;
        bump(deposits, g.name, move);
      }
      // Below 0: more was paid from the goal than put in.
      out.deposits = [...deposits].map(([name, v]) => ({ name, amount: round2(v) })).filter((r) => r.amount).sort((x, y) => y.amount - x.amount || (x.name < y.name ? -1 : 1));
    }
    const { accounts, free, taken } = freeAccounts(wallets, balance, goalBalance, rate);
    out.accounts = accounts;
    const total = (rs: Row[]) => sum(rs.map((r) => r.amount));
    out.start = round2(free - total(out.incomes) + total(out.expenses) + total(out.deposits) + out.lent);
    for (const [id, g] of goals) g.places = [...(taken.get(id) ?? [])].map(([w, v]) => ({ account: walletById.get(w)?.name ?? "", amount: round2(v) })).filter((p) => p.account && p.amount > 0);
    if (budget && monthRange(m)[1] >= budget.startDay) out.budget = round2(budget.amount);
    res.months.push(out);
  }
  res.goals = [...goals.values()].map((g) => ({ ...g, collected: round2(Math.max(0, g.collected)) }));
  return res;
}

/**
 * Accounts used only to put money aside, such as a recurring deposit: nothing was ever bought from them,
 * money went in at least twice and more often than out, and at most a tenth of it was income (interest).
 */
function savingsWallets(txns: RawTxn[], categories: Map<string, RawCategory>): Set<string> {
  const uses = new Map<string, { in: number; out: number; total: number; earned: number; spent: boolean }>();
  for (const t of txns) {
    const u = uses.get(t.wallet) ?? { in: 0, out: 0, total: 0, earned: 0, spent: false };
    uses.set(t.wallet, u);
    if (t.amount > 0) {
      u.in++;
      u.total += t.amount;
    } else if (t.amount < 0) u.out++;
    if (t.cat === CORRECTION) continue;
    if (t.amount > 0 && categories.get(t.cat)?.income) u.earned += t.amount;
    else u.spent = true;
  }
  return new Set([...uses].filter(([, u]) => !u.spent && u.in >= 2 && u.in > u.out && u.earned <= u.total / 10).map(([w]) => w));
}

/** Takes each goal's money out of the account holding most of it, then the next, never below zero. */
function freeAccounts(wallets: RawWallet[], balance: Map<string, number>, goals: Map<string, Map<string, number>>, rate: (currency: string) => number | null) {
  const left = new Map(balance);
  /** NPR of each goal found in each account. */
  const taken = new Map<string, Map<string, number>>();
  const currency = new Map(wallets.map((w) => [w.id, w.currency]));
  const fxOf = (w: string) => rate(currency.get(w) ?? HOME) ?? 0;
  for (const id of [...goals.keys()].sort()) {
    const held = goals.get(id)!;
    let need = 0;
    for (const [w, v] of held) need += v * fxOf(w);
    const order = [...left.keys()].sort((a, b) => (held.get(b) ?? 0) - (held.get(a) ?? 0) || (a < b ? -1 : 1));
    for (const w of order) {
      const fx = fxOf(w);
      const have = left.get(w)!;
      if (need <= 0 || fx <= 0 || have <= 0) continue;
      const take = Math.min(need, have * fx);
      left.set(w, have - take / fx);
      need -= take;
      if (!taken.has(id)) taken.set(id, new Map());
      taken.get(id)!.set(w, take);
    }
  }
  let free = 0;
  const accounts: AccountBalance[] = [];
  for (const w of wallets) {
    const fx = rate(w.currency);
    if (!w.name || fx === null) continue;
    const cur = w.currency || HOME;
    const amount = round2(left.get(w.id) ?? 0);
    free += amount * fx;
    const twin = accounts.find((a) => a.account.toLowerCase() === w.name.toLowerCase() && a.currency === cur);
    if (twin) twin.amount = round2(twin.amount + amount);
    else accounts.push({ account: w.name, amount, currency: cur });
  }
  return { accounts, free, taken };
}
