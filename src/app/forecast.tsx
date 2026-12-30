/** Every category of the prediction, for this month or the next. Opened from Home. */
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Card, Screen, Tabs, Txt } from "@/components/ui";
import { ForecastRows, forecastRows } from "@/features/home/CategoryForecast";
import type { MonthView } from "@/features/home/MonthTiles";
import { formatNPR } from "@/lib/format";
import { useWorkspace } from "@/store";

export default function Forecast() {
  const { view: first } = useLocalSearchParams<{ view?: string }>();
  const { prediction, outlook } = useWorkspace();
  const [picked, setView] = useState<MonthView>(first === "next" ? "next" : "now");
  const both = prediction.predicted_total_expense > 0 && !!outlook;
  const view: MonthView = both ? picked : outlook ? "now" : "next";
  const rows = forecastRows(prediction, outlook, view);
  return (
    <Screen>
      {both ? <Tabs options={[{ value: "now", label: "This month" }, { value: "next", label: "Next month" }]} value={view} onChange={setView} /> : null}
      {rows.length ? (
        <Card>
          <Txt color="mutedText">{view === "now" ? outlook?.month : prediction.next_month} will likely cost</Txt>
          <Txt kind="hero" amount>{formatNPR(view === "now" ? (outlook?.projected ?? 0) : prediction.predicted_total_expense)}</Txt>
          <ForecastRows rows={rows} view={view} />
          {view === "next" && prediction.predicted_savings >= 1 ? (
            <Txt kind="small" color="mutedText">You also usually set aside {formatNPR(prediction.predicted_savings)} a month. That is saving, so it is not counted as spending.</Txt>
          ) : null}
        </Card>
      ) : (
        <Txt color="mutedText">Nothing to show yet. Add what you spend and it appears here.</Txt>
      )}
    </Screen>
  );
}
