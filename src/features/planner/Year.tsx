import { useState } from "react";
import { View } from "react-native";
import { Between, Button, Card, Chips, Fact, Problem, Select, Txt } from "@/components/ui";
import { calendar } from "@/core/bs";
import { shareText } from "@/files";
import { formatNPR } from "@/lib/format";
import { SAVINGS_BUCKET } from "@/lib/money";
import { summariseYears, yearToCSV, type YearBasis } from "@/lib/year";
import { errorText, useWorkspace } from "@/store";

/** A whole year of the chosen calendar. With Nepali months also Nepal's fiscal year, from Shrawan to Ashadh. */
export function Year() {
  const { months } = useWorkspace();
  const [basis, setBasis] = useState<YearBasis>("bs");
  const [key, setKey] = useState<number | null>(null);
  const [error, setError] = useState("");
  const years = summariseYears(months, calendar() === "nepali" ? basis : "bs");
  const y = years.find((v) => v.key === key) ?? years[0];
  if (!y) return null;
  return (
    <>
      {calendar() === "nepali" ? <Chips wrap options={[{ value: "bs", label: "Baisakh to Chaitra" }, { value: "fiscal", label: "Shrawan to Ashadh (fiscal)" }]} value={basis} onChange={(b) => { setBasis(b); setKey(null); }} /> : null}
      <Select label="Year" value={y.key} options={years.map((v) => ({ value: v.key, label: v.label }))} onChange={setKey} />
      <Card title={y.label}>
        <Fact label="Income" value={formatNPR(y.income)} color="primary" />
        <Fact label="Spent" value={`- ${formatNPR(y.spent)}`} color="destructive" />
        <Fact label="Saved" value={formatNPR(y.saved)} />
        <Fact strong label="Left over" value={formatNPR(y.left)} />
        <Button small variant="secondary" title="Share as a spreadsheet (CSV)" onPress={() => void shareText(`budget-${y.label.replace("/", "-")}.csv`, yearToCSV(y), "text/csv").catch((e) => setError(errorText(e)))} />
        <Problem text={error} />
      </Card>
      <Card title="Month by month">
        {y.rows.map((r) => (
          <Between key={r.name}>
            <View style={{ flex: 1 }}>
              <Txt>{r.name}</Txt>
              <Txt kind="small" color="mutedText">{formatNPR(r.income)} in, {formatNPR(r.spent)} out</Txt>
            </View>
            <Txt amount color={r.left < 0 ? "destructive" : "foreground"}>{formatNPR(r.left)}</Txt>
          </Between>
        ))}
      </Card>
      <Card title="Biggest spending">
        {y.topCategories.filter((c) => c.bucket !== SAVINGS_BUCKET).slice(0, 10).map((c) => <Fact key={c.category + c.bucket} label={c.category} value={formatNPR(c.total)} />)}
      </Card>
      {y.incomeSources.length ? <Card title="Income sources">{y.incomeSources.map((s) => <Fact key={s.source} label={s.source} value={formatNPR(s.total)} color="primary" />)}</Card> : null}
    </>
  );
}
