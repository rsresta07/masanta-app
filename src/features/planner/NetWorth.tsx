import { BarChart } from "@/components/BarChart";
import { Card, Fact, Line, Txt } from "@/components/ui";
import { netWorth } from "@/data/planner";
import { formatNPR } from "@/lib/format";
import { useData, useWorkspace } from "@/store";
import { useColors } from "@/theme";

/** What you own minus what you owe, month by month. */
export function NetWorth() {
  const c = useColors();
  const { months, rates } = useWorkspace();
  const points = useData((db) => netWorth(db, months, rates), [months, rates]);
  const last = points[points.length - 1];
  if (!last) return null;
  const change = points.length > 1 ? last.net - points[points.length - 2].net : 0;
  return (
    <Card>
      <Txt color="mutedText">What you own, minus what you owe</Txt>
      <Txt kind="hero" amount>{formatNPR(last.net)}</Txt>
      {points.length > 1 ? <Txt color={change >= 0 ? "primary" : "warning"}>{formatNPR(Math.abs(change))} {change >= 0 ? "more" : "less"} than a month ago</Txt> : null}
      <Fact label="In accounts" value={formatNPR(last.assets)} />
      <Fact label="In goals" value={formatNPR(last.savings)} />
      {last.loans ? <Fact label={last.loans > 0 ? "Owed to you" : "You owe people"} value={last.loans > 0 ? formatNPR(last.loans) : `- ${formatNPR(-last.loans)}`} /> : null}
      <Fact label="Debts" value={`- ${formatNPR(last.debts)}`} />
      <Line />
      <BarChart rows={points.map((p) => ({ name: p.month, values: [Math.max(0, p.net)] }))} series={[{ label: "Net worth", color: c.primary }]} />
    </Card>
  );
}
