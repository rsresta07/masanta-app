/** Every entry, newest first, by day. A SectionList draws only the rows on screen, so thousands are fine. */
import { Search, SlidersHorizontal } from "@/components/icons";
import { useState } from "react";
import { SectionList, View } from "react-native";
import { Between, Button, Chips, Field, PopupButton, Row, Txt } from "@/components/ui";
import type { Entry } from "@/core/types";
import { listEntries } from "@/data/entries";
import { EntryRow } from "@/features/EntryRow";
import { formatDay, formatNPR } from "@/lib/format";
import { SAVINGS_BUCKET } from "@/lib/money";
import { useData } from "@/store";
import { space, useColors } from "@/theme";

const PAGE = 60;
const KINDS = [
  { value: "", label: "All" },
  { value: "expense", label: "Spending" },
  { value: "income", label: "Income" },
  { value: "saving", label: "Savings" },
  { value: "loan", label: "Lent and borrowed" },
  { value: "transfer", label: "Transfers" },
];

/** Income minus spending. Money moved to savings or between accounts is neither. */
const dayTotal = (list: Entry[]) => list.reduce((s, e) => s + (e.kind === "income" ? e.amount : e.kind === "expense" && e.bucket !== SAVINGS_BUCKET ? -e.amount : 0), 0);

/** Nothing on a day with only savings, loans or transfers. */
const DayTotal = ({ amount }: { amount: number }) => (Math.abs(amount) < 0.005 ? null : <Txt kind="small" color="mutedText">{amount < 0 ? "-" : "+"}{formatNPR(Math.abs(amount))}</Txt>);

export default function Transactions() {
  const c = useColors();
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const show = (k: string) => { setKind(k); setLimit(PAGE); };
  const [limit, setLimit] = useState(PAGE);
  const { items, total } = useData((db) => listEntries(db, { search, kind, limit }), [search, kind, limit]);

  const days: { title: string; data: Entry[] }[] = [];
  for (const e of items) {
    const last = days[days.length - 1];
    if (last?.title === e.date) last.data.push(e);
    else days.push({ title: e.date, data: [e] });
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <View style={{ paddingHorizontal: space.lg, paddingBottom: space.md, gap: space.md }}>
        <Row style={{ gap: space.xs }}>
          <Field icon={Search} placeholder="Search" accessibilityLabel="Search title, note, category or account" value={search} onChangeText={(t) => { setSearch(t); setLimit(PAGE); }} style={{ backgroundColor: c.card, flex: 1 }} />
          <PopupButton icon={SlidersHorizontal} color={kind ? "primary" : "mutedText"} label="Choose what the list shows" title="What the list shows">
            {(close) => <Chips wrap options={KINDS} value={kind} onChange={(k) => { show(k); close(); }} />}
          </PopupButton>
        </Row>
        {kind ? <Between><Txt color="mutedText">Only {KINDS.find((k) => k.value === kind)?.label.toLowerCase()}</Txt><Button small variant="ghost" title="Show all" onPress={() => show("")} /></Between> : null}
      </View>
      <SectionList
        sections={days}
        stickySectionHeadersEnabled // Android leaves it off
        keyExtractor={(e) => String(e.id)}
        renderItem={({ item }) => <View style={{ backgroundColor: c.card, paddingHorizontal: space.lg }}><EntryRow entry={item} /></View>}
        renderSectionHeader={({ section }) => (
          <Between style={{ backgroundColor: c.background, paddingHorizontal: space.lg, paddingVertical: space.sm }}>
            <Txt kind="small" bold>{formatDay(section.title)}</Txt>
            {/* The last day may continue on the next page, so its total would be wrong. */}
            {section !== days[days.length - 1] || items.length === total ? <DayTotal amount={dayTotal(section.data)} /> : null}
          </Between>
        )}
        ListEmptyComponent={<Txt color="mutedText" style={{ textAlign: "center", padding: 32 }}>{search || kind ? "Nothing matches that." : "No entries yet. Tap + to add one."}</Txt>}
        onEndReached={() => items.length < total && setLimit(limit + PAGE)}
        onEndReachedThreshold={1}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: space.xl }}
      />
    </View>
  );
}
