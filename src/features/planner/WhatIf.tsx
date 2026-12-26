import { useState } from "react";
import { View } from "react-native";
import { Between, Card, Chips, Select, Txt } from "@/components/ui";
import { pickCurrentMonth } from "@/core/types";
import { listGoals } from "@/data/goals";
import { formatNPR } from "@/lib/format";
import { SAVINGS_BUCKET } from "@/lib/money";
import { projectGoal, type GoalProjection } from "@/lib/whatif";
import { useData, useWorkspace } from "@/store";

const CUTS = [0, 10, 25, 50, 100].map((value) => ({ value, label: value === 100 ? "All" : value ? `${value}%` : "Same" }));
const when = (p: GoalProjection) => (p.months === null ? "never at this rate" : p.months === 0 ? "already done" : `${p.months} ${p.months === 1 ? "month" : "months"} (${p.label})`);

/** Try spending less on something and see how much sooner a goal is done. Changes nothing. */
export function WhatIf() {
  const { months, prediction } = useWorkspace();
  const goals = useData(listGoals).filter((g) => g.target_amount > g.collected_total);
  const [cuts, setCuts] = useState<Record<string, number>>({});
  const [name, setName] = useState("");
  // Next month's likely figures: early in a month, what is spent so far says little.
  const spending = prediction.category_predictions.filter((c) => c.bucket !== SAVINGS_BUCKET && c.predicted_amount >= 1).slice(0, 8);
  const goal = goals.find((g) => g.name === name) ?? goals[0];
  const label = pickCurrentMonth(months)?.name ?? "";
  if (!spending.length) return <Card><Txt color="mutedText">Add some spending first, then try cutting it here.</Txt></Card>;

  const freed = spending.reduce((s, c) => s + (c.predicted_amount * (cuts[c.category] ?? 0)) / 100, 0);
  const left = goal ? goal.target_amount - goal.collected_total : 0;
  return (
    <>
      <Card title={`That frees ${formatNPR(freed)} a month`} note={freed > 0 ? `${formatNPR(freed * 12)} a year` : "Pick below where you would spend less."}>
        {goal ? (
          <>
            <Select label="Which goal should get it?" value={goal.name} options={goals.map((g) => ({ value: g.name, label: g.name }))} onChange={setName} />
            <Txt color="mutedText">Now, at {formatNPR(goal.monthly_pace)} a month: {when(projectGoal(left, goal.monthly_pace, label))}</Txt>
            <Txt bold color="primary">With the cuts: {when(projectGoal(left, goal.monthly_pace + freed, label))}</Txt>
          </>
        ) : (
          <Txt color="mutedText">Add a goal to see how much sooner it gets done.</Txt>
        )}
      </Card>
      <Card title="Spend less on" note="Pick how much less you would spend on each. These are next month's likely amounts.">
        {spending.map((c) => (
          <View key={c.category + c.bucket} style={{ gap: 6 }}>
            <Between>
              <Txt lines={1} style={{ flex: 1 }}>{c.category}</Txt>
              <Txt amount>{formatNPR(c.predicted_amount * (1 - (cuts[c.category] ?? 0) / 100))}</Txt>
            </Between>
            <Chips options={CUTS} value={cuts[c.category] ?? 0} onChange={(v) => setCuts({ ...cuts, [c.category]: v })} />
          </View>
        ))}
      </Card>
    </>
  );
}
