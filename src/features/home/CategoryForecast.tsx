import { useRouter } from "expo-router";
import { View } from "react-native";
import { Bar, Between, Button, Card, CategoryIcon, Row, Txt } from "@/components/ui";
import type { BudgetPrediction, Outlook } from "@/core/types";
import { categoryReason } from "@/lib/forecast";
import { formatNPR } from "@/lib/format";
import { lookOf } from "@/lib/look";
import { SAVINGS_BUCKET } from "@/lib/money";
import { useWorkspace } from "@/store";
import type { MonthView } from "./MonthTiles";

const FIRST = 5;

interface ForecastRow { key: string; name: string; likely: number; spent: number; text: string }

/** Which categories make up the prediction, biggest first. */
export const forecastRows = (pred: BudgetPrediction, outlook: Outlook | null, view: MonthView): ForecastRow[] =>
  view === "now"
    ? (outlook?.categories ?? [])
        .filter((c) => c.projected >= 1)
        .map((c) => ({ key: c.category + c.bucket, name: c.category, likely: c.projected, spent: c.spent, text: c.spent > 0 ? `${formatNPR(c.spent)} so far` : "Nothing yet" }))
    : pred.category_predictions
        .filter((c) => c.bucket !== SAVINGS_BUCKET && c.predicted_amount >= 1)
        .map((c) => ({ key: c.category + c.bucket, name: c.category, likely: c.predicted_amount, spent: 0, text: categoryReason(c) + (c.confidence === "low" && !c.planned && c.high > 0 ? `, varies up to ${formatNPR(c.high)}` : "") }));

export function ForecastRows({ rows, view }: { rows: ForecastRow[]; view: MonthView }) {
  const { looks } = useWorkspace();
  const top = Math.max(...rows.map((r) => r.likely));
  return rows.map((r) => {
    const { color } = lookOf(r.name, looks);
    return (
      <Row key={r.key}>
        <CategoryIcon name={r.name} />
        <View style={{ flex: 1, gap: 4 }}>
          <Between>
            <Txt lines={1} style={{ flex: 1 }}>{r.name}</Txt>
            <Txt amount>{formatNPR(r.likely)}</Txt>
          </Between>
          {view === "now" ? <Bar value={r.spent} ghost={r.likely} max={top} color={color} /> : <Bar value={r.likely} max={top} color={color} />}
          <Txt kind="small" color="mutedText">{r.text}</Txt>
        </View>
      </Row>
    );
  });
}

/** The biggest few on Home; the rest is on a page of its own. */
export function CategoryForecast({ pred, outlook, view }: { pred: BudgetPrediction; outlook: Outlook | null; view: MonthView }) {
  const router = useRouter();
  const rows = forecastRows(pred, outlook, view);
  if (!rows.length) return null;
  return (
    <Card title="What you will likely spend it on">
      <ForecastRows rows={rows.slice(0, FIRST)} view={view} />
      {rows.length > FIRST ? <Button small variant="secondary" title="See more" onPress={() => router.push({ pathname: "/forecast", params: { view } })} /> : null}
    </Card>
  );
}
