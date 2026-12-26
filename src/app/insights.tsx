/** Charts over the last months, and one month by category. */
import { useState } from "react";
import { View } from "react-native";
import { BarChart } from "@/components/BarChart";
import { Bar, Between, Card, Chips, Labeled, Screen, Select, Txt } from "@/components/ui";
import { pickCurrentMonth } from "@/core/types";
import { SPENDING_BUCKETS } from "@/lib/alerts";
import { bucketLabel } from "@/lib/buckets";
import { formatNPR } from "@/lib/format";
import { lookOf } from "@/lib/look";
import { monthFigures, SAVINGS_BUCKET } from "@/lib/money";
import { useWorkspace } from "@/store";
import { useColors } from "@/theme";

export default function Insights() {
  const c = useColors();
  const { months, looks } = useWorkspace();
  const [span, setSpan] = useState(6);
  const [picked, setPicked] = useState<number | null>(null);
  const shown = months.filter((m) => m.is_current || m.days_left === 0).slice(0, span).reverse();
  const month = months.find((m) => m.id === picked) ?? pickCurrentMonth(months);
  const flow = shown.map((m) => {
    const { spent, saved } = monthFigures(m);
    return { name: m.name, values: [m.total_net_income, spent, Math.max(0, saved)] };
  });
  const types = shown.map((m) => ({ name: m.name, values: SPENDING_BUCKETS.map((b) => m.expenses.filter((e) => e.bucket === b).reduce((s, e) => s + e.amount, 0)) }));
  const colors = [c.chart1, c.chart2, c.chart3];
  const cats = (month?.expenses ?? []).filter((e) => e.bucket !== SAVINGS_BUCKET && e.amount > 0).sort((a, b) => b.amount - a.amount);
  const total = cats.reduce((s, e) => s + e.amount, 0);
  return (
    <Screen>
      <Labeled label="Show the last"><Chips options={[3, 6, 12].map((n) => ({ value: n, label: `${n} months` }))} value={span} onChange={setSpan} /></Labeled>
      <Card title="Money in and out" note="When spent is shorter than income, you had money over.">
        <BarChart key={`f${span}`} rows={flow} series={["Income", "Spent", "Saved"].map((label, i) => ({ label, color: colors[i] }))} />
      </Card>
      <Card title="Needs and wants" note="What you spent on. Savings are not part of it.">
        <BarChart key={`t${span}`} stacked rows={types} series={SPENDING_BUCKETS.map((b, i) => ({ label: bucketLabel(b), color: colors[i] }))} />
      </Card>
      <Card title="Where it went" note={`${formatNPR(total)} spent in ${month?.name ?? "this month"}`}>
        <Select label="Month" value={month?.id ?? null} options={months.map((m) => ({ value: m.id, label: m.name }))} onChange={setPicked} />
        {cats.length ? cats.map((e) => (
          <View key={e.category + e.bucket} style={{ gap: 5 }}>
            <Between>
              <Txt lines={1} style={{ flex: 1 }}>{e.category}</Txt>
              <Txt kind="small" color="mutedText">{Math.round((e.amount / total) * 100)}%</Txt>
              <Txt amount>{formatNPR(e.amount)}</Txt>
            </Between>
            <Bar value={e.amount} max={cats[0].amount} color={lookOf(e.category, looks).color} />
          </View>
        )) : <Txt color="mutedText">Nothing spent in this month yet.</Txt>}
      </Card>
    </Screen>
  );
}
