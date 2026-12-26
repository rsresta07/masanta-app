import { useRouter } from "expo-router";
import { Pencil } from "@/components/icons";
import { View } from "react-native";
import { Bar, Between, Button, Card, CategoryIcon, Fact, Line, Row, Txt } from "@/components/ui";
import type { BudgetMonth } from "@/core/types";
import { bucketLabel, bucketTargets } from "@/lib/buckets";
import { formatMoney, heldIn } from "@/lib/currency";
import { formatDateRange, formatDaysLeft, formatNPR } from "@/lib/format";
import { monthFigures, SAVINGS_BUCKET, startedWith } from "@/lib/money";
import { useColors } from "@/theme";

/** A month in full: its money, how each part does against its target, and every line. */
export function MonthDetails({ month: m }: { month: BudgetMonth }) {
  const c = useColors();
  const router = useRouter();
  const { spent, saved, lent, left } = monthFigures(m);
  // Money put into goals is moved, not spent: it is one line above the total and nowhere else here.
  const spending = m.expenses.filter((e) => e.bucket !== SAVINGS_BUCKET);
  const edit = () => router.push({ pathname: "/month/[id]", params: { id: m.id } });
  return (
    <>
      <Card title={m.name} note={`${formatDateRange(m.start_date, m.end_date)}\n${formatDaysLeft(m.days_left, m.days)}`} right={<Button small variant="secondary" icon={Pencil} title="Edit" onPress={edit} />}>
        <Fact label="Started with" value={formatNPR(startedWith(m))} />
        <Fact label="Income" value={formatNPR(m.total_net_income)} color="primary" />
        <Fact label="Spent" value={`- ${formatNPR(spent)}`} color="destructive" />
        {saved < 0 ? <Fact label="Taken from savings" value={formatNPR(-saved)} /> : null}
        {saved > 0 ? <Fact label="Saved" hint="Not spent. See Goals" value={`- ${formatNPR(saved)}`} /> : null}
        {lent > 0 ? <Fact label="Lent out" hint="Not spent. See Lent and borrowed" value={`- ${formatNPR(lent)}`} /> : null}
        {lent < 0 ? <Fact label="Borrowed or given back" value={formatNPR(-lent)} /> : null}
        <Line />
        <Fact strong label="Left" value={formatNPR(left)} color={left < 0 ? "destructive" : "foreground"} />
      </Card>

      <Card title="How your budget is going" note={m.budget > 0 ? `${formatNPR(m.budget)} to spend this month` : "No budget set. Tap Edit to add one."}>
        {bucketTargets(m).filter((t) => t.bucket !== SAVINGS_BUCKET).map((t) => {
          const used = spending.filter((e) => e.bucket === t.bucket).reduce((s, e) => s + e.amount, 0);
          const over = t.target > 0 && used > t.target;
          return (
            <View key={t.bucket} style={{ gap: 6 }}>
              <Between>
                <Txt>{bucketLabel(t.bucket)}</Txt>
                <Txt kind="small" color="mutedText"><Txt kind="small" amount color={over ? "destructive" : "foreground"}>{formatNPR(used)}</Txt>{t.target > 0 ? ` of ${formatNPR(t.target)}` : " spent"}</Txt>
              </Between>
              {t.target > 0 ? <Bar value={used} max={t.target} color={over ? c.destructive : c.primary} /> : null}
            </View>
          );
        })}
      </Card>

      <Card title="Where it went">
        {spending.length ? [...spending].sort((a, b) => b.amount - a.amount).map((e) => (
          <Row key={e.category + e.bucket}>
            <CategoryIcon name={e.category} size={36} />
            <View style={{ flex: 1 }}>
              <Txt lines={1}>{e.category}</Txt>
              <Txt kind="small" color="mutedText">{bucketLabel(e.bucket)}</Txt>
            </View>
            <Txt amount>{formatNPR(e.amount)}</Txt>
          </Row>
        )) : <Txt color="mutedText">Nothing spent yet.</Txt>}
      </Card>

      {m.incomes.length ? <Card title="Income">{m.incomes.map((i) => <Fact key={i.source} label={i.source} value={formatNPR(i.amount)} color="primary" />)}</Card> : null}
      <Card title="Accounts">
        {m.accounts.map((a) => <Fact key={a.account} label={a.account} hint={[a.savings && "Savings, not money to spend", a.in_goals && `${formatMoney(a.in_goals, a.currency)} of it is for goals`].filter(Boolean).join(". ") || undefined} value={formatMoney(heldIn(a), a.currency)} />)}
        {m.is_current ? <Button small variant="secondary" title="Edit accounts" onPress={() => router.push("/accounts")} /> : null}
      </Card>
    </>
  );
}
