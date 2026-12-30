import { useRouter } from "expo-router";
import { View } from "react-native";
import { Between, Button, Card, Fact, Total, Txt } from "@/components/ui";
import type { BudgetMonth, Outlook } from "@/core/types";
import { dailyParts, outlookText } from "@/lib/forecast";
import { formatNPR } from "@/lib/format";
import { monthFigures, startedWith } from "@/lib/money";
import { radius, space, tint, useColors } from "@/theme";
import { PredictionBar } from "./PredictionBar";

const TONE = { good: "primary", warn: "warning", bad: "destructive", muted: "mutedText" } as const;

/** What the current month will have cost by its last day, and what is safe to spend today. `amount` when no tile above says the forecast. */
export function ThisMonth({ outlook: o, month, amount }: { outlook: Outlook; month: BudgetMonth; amount: boolean }) {
  const c = useColors();
  const router = useRouter();
  const counted = month.accounts.filter((a) => !a.savings);
  const text = outlookText(o);
  // Only what really happened: income that has not come in is never shown as money you have.
  const { spent, saved, lent, left } = monthFigures(month);
  const daily = dailyParts(o, left);
  const guessing = o.status === "unknown" && o.projected <= o.spent;
  const kept = [o.kept_back > 0 && `${formatNPR(o.kept_back)} for savings`, o.planned > 0 && `${formatNPR(o.planned)} for planned costs`].filter(Boolean).join(" and ");
  return (
    <Card>
      <Between>
        {amount ? <Txt color="mutedText">{guessing ? `Spent in ${o.month}` : `${o.month} will likely cost`}</Txt> : <Txt kind="title">{o.month}</Txt>}
        <Txt kind="small" color="mutedText">{o.days_left <= 1 ? "Last day" : `${o.days_left} days left`}</Txt>
      </Between>
      {amount ? <Txt kind="hero" amount>{formatNPR(o.projected)}</Txt> : null}
      <Txt bold color={TONE[text.tone]}>{text.headline}</Txt>
      {o.festival ? <Txt color="mutedText">{o.festival} falls in this month. Plan the extra costs below so they are counted.</Txt> : null}
      <PredictionBar low={o.low} high={o.high} likely={o.projected} spent={o.spent} limit={o.budget} />
      <Between>
        <Txt kind="small" color="mutedText">{formatNPR(o.spent)} spent so far</Txt>
        {o.budget > 0 ? <Txt kind="small" color="mutedText">{formatNPR(o.budget)} budget</Txt> : null}
      </Between>

      <View style={{ backgroundColor: tint(c.primary, 0.1), borderRadius: radius.input, padding: space.lg, gap: space.sm }}>
        <Txt>You can spend each day</Txt>
        <View style={{ flexDirection: "row", gap: space.md }}>
          <Daily label="From your accounts" part={daily.accounts} />
          {daily.budget ? <Daily label="From your budget" part={daily.budget} /> : null}
        </View>
        {kept ? <Txt kind="small" color="mutedText">After keeping {kept}.</Txt> : null}
      </View>

      <Total label="Left now" value={formatNPR(left)} color={left < 0 ? "destructive" : "foreground"}>
        {o.high - o.low >= 1 ? <Txt kind="small" color="mutedText">The month could end anywhere from {formatNPR(o.low)} to {formatNPR(o.high)}.</Txt> : null}
        <Fact label="You started with" hint={counted.length > 3 ? `In ${counted.length} of ${month.accounts.length} accounts` : `In ${counted.map((a) => a.account).join(", ") || "no account"}`} value={formatNPR(startedWith(month))} />
        <Fact label="Income" value={formatNPR(o.income)} color="primary" />
        <Fact label="Spent so far" value={`- ${formatNPR(spent)}`} color="destructive" />
        {saved > 0 ? <Fact label="Put into savings" hint="Not spent. See Goals" value={`- ${formatNPR(saved)}`} /> : null}
        {saved < 0 ? <Fact label="Taken from savings" value={formatNPR(-saved)} /> : null}
        {lent > 0 ? <Fact label="Lent out" value={`- ${formatNPR(lent)}`} /> : null}
        {lent < 0 ? <Fact label="Borrowed or given back" value={formatNPR(-lent)} /> : null}
        <Button small variant="ghost" title="Change which accounts count" onPress={() => router.push("/accounts")} />
      </Total>
    </Card>
  );
}

function Daily({ label, part }: { label: string; part: { left: number; perDay: number } }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Txt kind="small" color="mutedText">{label}</Txt>
      <Txt kind="title" amount>{formatNPR(part.perDay)}</Txt>
      <Txt kind="small" color="mutedText">{formatNPR(part.left)} left</Txt>
    </View>
  );
}
