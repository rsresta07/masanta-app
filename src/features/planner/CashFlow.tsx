import { useRouter } from "expo-router";
import { View } from "react-native";
import { Between, Button, Card, Txt } from "@/components/ui";
import { pickCurrentMonth } from "@/core/types";
import { cashFlow } from "@/data/planner";
import { formatDay, formatNPR, formatShortDate } from "@/lib/format";
import { useData, useWorkspace } from "@/store";

/** Bills and pay on their dates, with what is left in the accounts after each. */
export function CashFlow() {
  const router = useRouter();
  const { months, rates } = useWorkspace();
  const month = pickCurrentMonth(months)!;
  const flow = useData((db, now) => cashFlow(db, month, rates, now), [month, rates]);
  if (!flow.events.length) {
    return (
      <Card title="Nothing is scheduled yet" note="Add your salary, rent and subscriptions and they appear here on their dates.">
        <Button variant="secondary" title="Add bills and income" onPress={() => router.push("/bills")} />
      </Card>
    );
  }
  return (
    <Card title={`Until ${formatShortDate(flow.until)}`} note={`Starting from ${formatNPR(flow.opening)} in your accounts`}>
      <Txt bold color={flow.lowest.balance < 0 ? "destructive" : "primary"}>
        {flow.lowest.balance < 0
          ? `Your balance would fall to ${formatNPR(flow.lowest.balance)} on ${formatShortDate(flow.lowest.date)}. Move money before then.`
          : `Lowest point ${formatNPR(flow.lowest.balance)} on ${formatShortDate(flow.lowest.date)}. That is enough.`}
      </Txt>
      {flow.events.map((e, i) => (
        <Between key={i}>
          <View style={{ flex: 1 }}>
            <Txt lines={1}>{e.name}</Txt>
            <Txt kind="small" color="mutedText">{formatDay(e.date)}</Txt>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Txt amount color={e.kind === "income" ? "primary" : "destructive"}>{e.kind === "income" ? "+" : "-"} {formatNPR(e.amount)}</Txt>
            <Txt kind="small" color="mutedText">{formatNPR(e.balance)} left</Txt>
          </View>
        </Between>
      ))}
    </Card>
  );
}
