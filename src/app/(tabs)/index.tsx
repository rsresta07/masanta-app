/** Home: what the accounts hold, and what this month and next month will likely cost. */
import { useRouter } from "expo-router";
import { FileUp, Plus } from "@/components/icons";
import { useState } from "react";
import { Button, Card, Screen, Txt } from "@/components/ui";
import { pickCurrentMonth } from "@/core/types";
import { listEntries } from "@/data/entries";
import { CashewNote } from "@/features/CashewUpdates";
import { Accounts } from "@/features/home/Accounts";
import { Alerts } from "@/features/home/Alerts";
import { CategoryForecast } from "@/features/home/CategoryForecast";
import { MoneyGraph } from "@/features/home/MoneyGraph";
import { MonthTiles, type MonthView } from "@/features/home/MonthTiles";
import { NextMonth } from "@/features/home/NextMonth";
import { PlannedCosts } from "@/features/home/PlannedCosts";
import { BackupReminder, LockLost, PaymentsToCheck, WaitingEntry } from "@/features/home/Reminders";
import { ThisMonth } from "@/features/home/ThisMonth";
import { TrackRecord } from "@/features/home/TrackRecord";
import { EntryRow } from "@/features/EntryRow";
import { useData, useWorkspace } from "@/store";

export default function Home() {
  const router = useRouter();
  const [view, setView] = useState<MonthView>("now");
  const { months, prediction, outlook, rates, planned } = useWorkspace();
  const recent = useData((db) => listEntries(db, { limit: 5 }).items);
  const month = pickCurrentMonth(months);
  if (!month) return null;

  const hasForecast = prediction.predicted_total_expense > 0;
  const empty = !recent.length && months.every((m) => !m.expenses.length && !m.total_net_income);
  if (empty) {
    return (
      <Screen>
        <PaymentsToCheck />
        <Card title="See what next month will cost" note="Everything stays on this phone. No account and no internet needed.">
          <Txt color="mutedText">Bring your history from Cashew and you get a forecast right away. Or start by adding what you spend; the forecast gets better as you add more.</Txt>
          <Button title="Import from Cashew" icon={FileUp} onPress={() => router.push("/import")} />
          <Button title="Add spending or income" icon={Plus} variant="secondary" onPress={() => router.push("/entry")} />
        </Card>
        <Accounts accounts={month.accounts} />
        <PlannedCosts plans={planned} month={month} />
      </Screen>
    );
  }

  const both = hasForecast && !!outlook;
  const shown: MonthView = !both ? (outlook ? "now" : "next") : view;
  return (
    <Screen>
      <CashewNote />
      <LockLost />
      <WaitingEntry />
      <PaymentsToCheck />
      <Accounts accounts={month.accounts} />
      <MoneyGraph months={months} month={month} rates={rates} />
      {both ? (
        <MonthTiles view={shown} onPick={setView} now={{ name: outlook.month, amount: outlook.projected }} next={{ name: prediction.next_month, amount: prediction.predicted_total_expense }} />
      ) : null}
      {shown === "now" && outlook ? <ThisMonth outlook={outlook} month={month} amount={!both} /> : null}
      {shown === "next" ? <NextMonth pred={prediction} startsIn={month.days_left} amount={!both} /> : null}
      <Alerts months={months} month={month} forecast={!!outlook} />
      <BackupReminder />
      <CategoryForecast pred={prediction} outlook={outlook} view={shown} />
      <PlannedCosts plans={planned} month={month} />
      {recent.length ? (
        <Card title="Latest transactions">
          {recent.map((e) => <EntryRow key={e.id} entry={e} showDate />)}
          <Button small variant="secondary" title="See more" onPress={() => router.navigate("/transactions")} />
        </Card>
      ) : null}
      <TrackRecord pred={prediction} />
    </Screen>
  );
}
