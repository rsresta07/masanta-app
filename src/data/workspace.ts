/** Everything Home and Budget show, computed from the stored months. Port of `GetBudgetWorkspaceHandler`. */
import { festivalOf, monthLabel, monthOfDay, toDay } from "../core/bs";
import { projectMonth } from "../core/outlook";
import { predict, type MonthSheet } from "../core/predict";
import type { BudgetMonth, Workspace } from "../core/types";
import { startedWith } from "../lib/money";
import { listCategories } from "./categories";
import type { Db } from "./db";
import { currentMonth, loadMonths } from "./months";
import { listPlanned, paidOneOffs } from "./planned";
import { getRates } from "./rates";
import { loadRules, postingAmount } from "./recurring";

export function getWorkspace(db: Db, now: Date): Workspace {
  const months = loadMonths(db, now);
  const planned = listPlanned(db, now);
  const oneOffs = paidOneOffs(db);
  const rules = loadRules(db);

  // What a goal paid out is no pattern to learn from: past months count only what was put in.
  const sheet = (m: BudgetMonth, now = false): MonthSheet => {
    const incomes: Record<string, number> = {};
    for (const i of m.incomes) incomes[i.source.toLowerCase()] = (incomes[i.source.toLowerCase()] ?? 0) + i.amount;
    return {
      month: m.name, start: startedWith(m) - m.lent, setAside: m.set_aside - m.set_aside_start, income: m.total_net_income, budget: m.budget, expenses: now ? m.expenses : m.expenses.filter((e) => e.amount > 0), incomes,
      festive: festivalOf(monthOfDay(toDay(m.start_date))).share, oneOffs: oneOffs.get(m.id) ?? [],
    };
  };
  const running = months.find((m) => m.is_current);
  const current = currentMonth(now);
  // Oldest first. A month in progress holds only part of its spending, so it is left out once there are
  // two finished months to learn from.
  const started = months.filter((m) => m.is_current || m.days_left === 0).reverse();
  const finished = started.filter((m) => !m.is_current && (m.expenses.length > 0 || m.total_net_income > 0));

  // A repeating entry in a category you also spend on otherwise (a film service under Fun) says nothing about
  // the whole category, so the history speaks for it. On its own in a category it is a known bill.
  const used = new Set(finished.flatMap((m) => [...m.expenses.map((e) => e.category.toLowerCase()), ...m.incomes.map((i) => i.source.toLowerCase())]));
  const known = (target: number) => {
    const out = new Map<string, { name: string; bucket: string; income: boolean; amount: number }>();
    for (const r of rules) {
      const name = r.category || r.name;
      if (name.toLowerCase() !== r.name.toLowerCase() && used.has(name.toLowerCase())) continue;
      const key = `${r.kind}|${name.toLowerCase()}|${r.bucket}`;
      const amount = postingAmount(r, target) + (out.get(key)?.amount ?? 0);
      out.set(key, { name, bucket: r.bucket, income: r.kind === "income", amount });
    }
    return [...out.values()];
  };

  const forecast = (target: number, from: BudgetMonth[]) => {
    const { share, name } = festivalOf(target);
    return predict(from.map((m) => sheet(m)), {
      target: monthLabel(target),
      futurePct: months[0]?.goal_future_pct ?? 20,
      known: known(target),
      current: running && sheet(running),
      planned: planned.filter((p) => p.month === monthLabel(target)),
      festive: share,
      festival: name,
      history: 36,
    });
  };
  return {
    months,
    prediction: forecast(current + 1, finished.length >= 2 ? finished : started),
    // This month must not predict itself.
    outlook: running ? projectMonth(sheet(running, true), forecast(current, finished), running.days, running.days_left, running.goal_future_pct) : null,
    rates: getRates(db),
    looks: listCategories(db, now),
    planned,
  };
}
