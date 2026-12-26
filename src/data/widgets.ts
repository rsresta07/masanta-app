/**
 * What the widgets on the home screen show, as finished texts. They sit outside the app lock, so amounts are left
 * out unless the person switched them on, and only the QR codes chosen for the widget are handed over.
 */
import type { Goal } from "../core/types";
import { formatNPR } from "../lib/format";
import { monthFigures } from "../lib/money";
import { amountsHidden } from "../lib/privacy";
import type { Db } from "./db";
import { listGoals } from "./goals";
import { loadMonths } from "./months";
import { listQrs } from "./qrs";
import { getSetting } from "./schema";

/** A title, one large figure with a line under it, and a bar. */
interface Figure {
  title: string;
  hero: string;
  label: string;
  /** Small, at the bottom. May be empty. */
  note: string;
  /** 0 to 100, or -1 for no bar. */
  percent: number;
}
export interface WidgetData {
  /** `until` is the last day it is true for. */
  month: (Figure & { until: string }) | null;
  goal: Figure | null;
  qrs: { name: string; dots: string }[];
}

const percentOf = (part: number, whole: number) => (whole > 0 ? Math.min(100, Math.max(0, Math.floor((part / whole) * 100))) : part > 0 ? 100 : 0);

/** The goal the person chose, else the one closest to done that is not done yet. */
export function widgetGoal(goals: Goal[], chosen: string): Goal | null {
  const share = (g: Goal) => (g.target_amount > 0 ? g.collected_total / g.target_amount : 0);
  const open = goals.filter((g) => share(g) < 1).sort((a, b) => share(b) - share(a));
  return goals.find((g) => g.name.toLowerCase() === chosen.toLowerCase()) ?? open[0] ?? goals[0] ?? null;
}

export function widgetData(db: Db, now: Date): WidgetData {
  const show = getSetting(db, "widget-amounts") === "1" && !amountsHidden();
  const month = loadMonths(db, now).find((m) => m.is_current);
  const goal = widgetGoal(listGoals(db, now), getSetting(db, "widget-goal"));
  return {
    month: month ? monthFigure(month, show) : null,
    goal: goal && goalFigure(goal, show),
    qrs: listQrs(db).filter((q) => q.widget).map((q) => ({ name: q.account, dots: q.dots })),
  };
}

function monthFigure(m: Parameters<typeof monthFigures>[0] & { name: string; end_date: string }, show: boolean) {
  const { spent, left } = monthFigures(m);
  const percent = left <= 0 && spent > 0 ? 100 : percentOf(spent, spent + left);
  const base = { title: m.name, until: m.end_date, percent };
  if (!show) return { ...base, hero: `${percent}%`, label: "of your money spent", note: "" };
  return { ...base, hero: formatNPR(left), label: "left", note: `${formatNPR(spent)} spent` };
}

function goalFigure(g: Goal, show: boolean): Figure {
  const target = g.target_amount > 0;
  const percent = target ? percentOf(g.collected_total, g.target_amount) : -1;
  const label = percent >= 100 ? "Done" : "saved";
  if (target) return { title: g.name, hero: `${percent}%`, label, note: show ? `${formatNPR(g.collected_total)} of ${formatNPR(g.target_amount)}` : "", percent };
  return show ? { title: g.name, hero: formatNPR(g.collected_total), label, note: "", percent } : { title: g.name, hero: "Saving", label: "No target set", note: "", percent };
}
