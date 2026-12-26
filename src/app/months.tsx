/** Every other month: pick one to see it, or fill a gap. */
import { useState } from "react";
import { Button, Card, Problem, Screen, Select } from "@/components/ui";
import { monthLabel } from "@/core/bs";
import { createMonth, missingMonths } from "@/data/months";
import { MonthDetails } from "@/features/MonthCard";
import { change, useData, useWorkspace } from "@/store";

export default function Months() {
  const { months } = useWorkspace();
  const missing = useData(missingMonths);
  const [picked, setPicked] = useState<number | null>(null);
  const [add, setAdd] = useState<number | null>(null);
  const [error, setError] = useState("");
  const month = months.find((m) => m.id === picked) ?? months.find((m) => !m.is_current && m.days_left === 0) ?? months[0];
  return (
    <Screen>
      <Select label="Which month do you want to see?" value={month?.id ?? null} options={months.map((m) => ({ value: m.id, label: m.is_current ? `${m.name} (now)` : m.name }))} onChange={setPicked} />
      {month ? <MonthDetails month={month} /> : null}
      {missing.length ? (
        <Card title="Add a missing month" note="Each new month starts by itself. Use this only for an earlier month that is not in the list, or to prepare next month.">
          <Select label="Which month?" value={add} options={missing.map((m) => ({ value: m, label: monthLabel(m) }))} onChange={setAdd} placeholder="Pick a month" />
          <Problem text={error} />
          <Button
            title="Add month"
            variant="secondary"
            disabled={add === null || !missing.includes(add)}
            onPress={() => {
              setError(change((db) => createMonth(db, add!)));
              setAdd(null);
            }}
          />
        </Card>
      ) : null}
    </Screen>
  );
}
