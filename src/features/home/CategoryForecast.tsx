import { useState } from "react";
import { View } from "react-native";
import { Bar, Between, Button, Card, CategoryIcon, Row, Txt } from "@/components/ui";
import type { BudgetPrediction, Outlook } from "@/core/types";
import { categoryReason } from "@/lib/forecast";
import { formatAbout, formatNPR } from "@/lib/format";
import { lookOf } from "@/lib/look";
import { SAVINGS_BUCKET } from "@/lib/money";
import { useWorkspace } from "@/store";
import type { MonthView } from "./MonthTiles";

const FIRST = 5;

/** Which categories make up the prediction, biggest first. */
export function CategoryForecast({ pred, outlook, view }: { pred: BudgetPrediction; outlook: Outlook | null; view: MonthView }) {
  const { looks } = useWorkspace();
  const [all, setAll] = useState(false);
  const rows =
    view === "now"
      ? (outlook?.categories ?? [])
          .filter((c) => c.projected >= 1)
          .map((c) => ({ key: c.category + c.bucket, name: c.category, likely: c.projected, spent: c.spent, text: c.spent > 0 ? `${formatNPR(c.spent)} so far` : "Nothing yet" }))
      : pred.category_predictions
          .filter((c) => c.bucket !== SAVINGS_BUCKET && c.predicted_amount >= 1)
          .map((c) => ({ key: c.category + c.bucket, name: c.category, likely: c.predicted_amount, spent: 0, text: categoryReason(c) + (c.confidence === "low" && !c.planned && c.high > 0 ? `, varies up to ${formatAbout(c.high)}` : "") }));
  if (!rows.length) return null;
  const top = Math.max(...rows.map((r) => r.likely));
  return (
    <Card title="Where it will likely go">
      {(all ? rows : rows.slice(0, FIRST)).map((r) => {
        const { color } = lookOf(r.name, looks);
        return (
          <Row key={r.key}>
            <CategoryIcon name={r.name} />
            <View style={{ flex: 1, gap: 4 }}>
              <Between>
                <Txt lines={1} style={{ flex: 1 }}>{r.name}</Txt>
                <Txt amount>{formatAbout(r.likely)}</Txt>
              </Between>
              {view === "now" ? <Bar value={r.spent} ghost={r.likely} max={top} color={color} /> : <Bar value={r.likely} max={top} color={color} />}
              <Txt kind="small" color="mutedText">{r.text}</Txt>
            </View>
          </Row>
        );
      })}
      {rows.length > FIRST ? <Button small variant="secondary" title={all ? "Show fewer" : `Show ${rows.length - FIRST} more`} onPress={() => setAll(!all)} /> : null}
      {view === "next" && pred.predicted_savings >= 1 ? (
        <Txt kind="small" color="mutedText">You also usually set aside about {formatAbout(pred.predicted_savings)} a month. That is saving, so it is not counted as spending.</Txt>
      ) : null}
    </Card>
  );
}
