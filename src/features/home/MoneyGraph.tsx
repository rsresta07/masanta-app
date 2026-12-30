import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { SlidersHorizontal } from "@/components/icons";
import { TimeChart } from "@/components/TimeChart";
import { Between, Button, Card, Chips, Labeled, PopupButton, Txt } from "@/components/ui";
import { bsIndex, dayOfMonth, localDay, monthLabel, monthNames, monthOfDay, toDay } from "@/core/bs";
import type { AccountBalance, BudgetMonth } from "@/core/types";
import { heldByDay } from "@/data/history";
import { setSetting } from "@/data/schema";
import { formatMoney, normaliseCurrency, type Rates } from "@/lib/currency";
import { readGraph, type GraphChoice } from "@/lib/graph";
import { change, useData, useSetting } from "@/store";
import { space } from "@/theme";

const MOST_BARS = 45;
const inWords = (day: number) => `${dayOfMonth(day)} ${monthLabel(monthOfDay(day))}`;
const namesOf = (list: AccountBalance[]) => list.map((a) => a.account);

/** What the accounts held each day, so one sees money go up and down. What it shows is chosen in a popup. */
export function MoneyGraph({ months, month, rates }: { months: BudgetMonth[]; month: BudgetMonth; rates: Rates }) {
  const graph = readGraph(useSetting("graph"));
  const [day, setDay] = useState<number | null>(null); // the point under the finger; the newest one otherwise
  useFocusEffect(useCallback(() => () => setDay(null), [setDay])); // coming back to Home, it is at today again
  const { accounts } = month;
  const spend = accounts.some((a) => !a.savings) ? accounts.filter((a) => !a.savings) : accounts;
  const chosen = accounts.filter((a) => graph.accounts?.includes(a.account));
  const shown = chosen.length ? chosen : spend; // also when the chosen ones were removed
  const names = namesOf(shown);
  const today = localDay(new Date());
  const earlier = months.filter((m) => m.start_date < month.start_date);
  const start = earlier.find((m) => m.start_date === graph.since) ?? earlier[0];
  const range = graph.range === "since" && !start ? "month" : graph.range;
  const from = range === "30" ? today - 29 : toDay((range === "since" ? start : month).start_date);
  const days = useData((db, now) => heldByDay(db, months, rates, names, from, now), [months, rates, names.join("\n"), from, today]);
  if (!accounts.length) return null;

  // Bars need room: over a longer time only every so many days, counted back from today.
  const every = graph.kind === "bars" ? Math.ceil(days.length / MOST_BARS) : 1;
  const points = days.filter((_, i) => (days.length - 1 - i) % every === 0);
  const at = points.findIndex((p) => p.day === day);
  const picked = at < 0 ? points.length - 1 : at;
  const point = points[picked];
  const money = (v: number) => formatMoney(v, shown.length === 1 ? normaliseCurrency(shown[0].currency) : undefined);
  const short = (d: number) => {
    const name = monthNames()[bsIndex(monthOfDay(d))].slice(0, 4);
    return days.length > 330 ? monthLabel(monthOfDay(d)).replace(/^\S+/, name) : `${dayOfMonth(d)} ${name}`;
  };
  const who = shown.length === accounts.length ? "All accounts" : names.join() === namesOf(spend).join() ? "Money to spend" : names.length < 3 ? names.join(" and ") : `${names.length} accounts`;
  const set = (patch: Partial<GraphChoice>) => {
    setDay(null);
    change((db) => void setSetting(db, "graph", JSON.stringify({ ...graph, ...patch })));
  };
  return (
    <Card style={{ gap: space.sm }}>
      <Between style={{ marginTop: -space.sm, marginRight: -space.sm }}>
        <Txt kind="title" amount style={{ flex: 1 }}>{point ? money(point.amount) : ""}</Txt>
        <PopupButton icon={SlidersHorizontal} label="Change the graph" title="What the graph shows">
          {(close) => (
            <>
              <Labeled label="Which accounts? Choose one or more.">
                <Chips
                  wrap
                  value={names}
                  options={accounts.map((a) => ({ value: a.account, label: a.account }))}
                  onChange={(name) => {
                    const next = names.includes(name) ? names.filter((n) => n !== name) : namesOf(accounts.filter((a) => a.account === name || names.includes(a.account)));
                    if (next.length) set({ accounts: next.join() === namesOf(spend).join() ? null : next });
                  }}
                />
              </Labeled>
              <Labeled label="Which time?">
                <Chips wrap value={range} onChange={(r) => set({ range: r })} options={[{ value: "30", label: "Last 30 days" }, { value: "month", label: "This month" }, ...(earlier.length ? [{ value: "since" as const, label: "Since a month" }] : [])]} />
              </Labeled>
              {range === "since" ? (
                <Labeled label="Since which month?">
                  <Chips options={earlier.map((m) => ({ value: m.start_date, label: m.name }))} value={start.start_date} onChange={(since) => set({ since })} />
                </Labeled>
              ) : null}
              <Labeled label="Which type of graph?">
                <Chips wrap value={graph.kind} onChange={(kind) => set({ kind })} options={[{ value: "line", label: "Line" }, { value: "area", label: "Filled line" }, { value: "bars", label: "Bars" }]} />
              </Labeled>
              <Button title="Done" onPress={close} />
            </>
          )}
        </PopupButton>
      </Between>
      {points.length > 1 ? (
        <TimeChart
          kind={graph.kind}
          values={points.map((p) => p.amount)}
          picked={picked}
          onPick={(i) => setDay(points[i].day)}
          onLeave={() => setDay(null)}
          labels={[short(points[0].day), short(points[Math.floor((points.length - 1) / 2)].day), "Today"]}
          pickedLabel={point.day === today ? undefined : inWords(point.day)}
          summary={`${who} over time. ${money(points[0].amount)} on ${inWords(points[0].day)}, ${money(points[points.length - 1].amount)} today`}
        />
      ) : (
        <Txt color="mutedText">There is not enough yet to draw. Come back tomorrow, or choose a longer time.</Txt>
      )}
    </Card>
  );
}
