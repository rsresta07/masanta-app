/** Payments read from notifications, and bills that are due. Each counts only once the person adds it. */
import { useRouter } from "expo-router";
import { Fragment, useState } from "react";
import { View } from "react-native";
import { Between, Button, Card, Problem, Row, Screen, Txt } from "@/components/ui";
import { addAsMove, addChecked, asEntry, dismiss, isClear, spendingSource, toCheck, undoDismiss, type ToCheck } from "@/data/captured";
import { formatDay, formatNPR } from "@/lib/format";
import { amountsHidden } from "@/lib/privacy";
import { change, useData, useWorkspace } from "@/store";

const SHOWN = 30;

export default function Captured() {
  const router = useRouter();
  const list = useData(toCheck);
  const source = useData(spendingSource);
  const [error, setError] = useState("");
  const [gone, setGone] = useState<{ item: ToCheck; at: number } | null>(null);
  // It takes the place of the card, so it is where the thumb already is.
  const undo = gone ? (
    <Between>
      <Txt color="mutedText" lines={1} style={{ flex: 1 }}>Ignored: {gone.item.name || gone.item.from}</Txt>
      <Button small variant="ghost" title="Undo" onPress={() => { setError(change((db) => undoDismiss(db, gone.item))); setGone(null); }} />
    </Between>
  ) : null;
  if (!list.length) {
    return (
      <Screen>
        {undo}
        <Problem text={error} />
        {source === "capture" ? (
          <Card title="Nothing to check" note="New payments show up here when you open the app." />
        ) : (
          <Card title="Let your phone write down payments" note="Your bank and wallet already tell you about each payment. Masanta can read that and prepare the entry.">
            <Button title="Set it up" onPress={() => router.push({ pathname: "/settings", params: { open: "source" } })} />
          </Card>
        )}
      </Screen>
    );
  }
  return (
    <Screen>
      <Txt kind="small" color="mutedText">These do not count yet. Tap Add if it is right, and Ignore if you do not want it.</Txt>
      <Problem text={error} />
      {list.slice(0, SHOWN).map((t, i) => (
        <Fragment key={t.id}>
          {gone?.at === i ? undo : null}
          <Item t={t} onError={setError} onDismiss={() => {
            const problem = change((db) => dismiss(db, t));
            setError(problem);
            if (!problem) setGone({ item: t, at: i });
          }} />
        </Fragment>
      ))}
      {gone && gone.at >= Math.min(list.length, SHOWN) ? undo : null}
      {list.length > SHOWN ? <Txt kind="small" color="mutedText">{list.length - SHOWN} older ones follow when these are done.</Txt> : null}
    </Screen>
  );
}

function Item({ t, onError, onDismiss }: { t: ToCheck; onError: (text: string) => void; onDismiss: () => void }) {
  const router = useRouter();
  const { rates } = useWorkspace();
  const clear = isClear(t);
  const move = t.twin?.move;
  const what = t.due ? (t.direction === "in" ? "Income that is due" : "Bill that is due") : t.from;
  // The wallet and its account often have the same name, and so do a bill and its category.
  const details = [...new Set([formatDay(t.date), what, t.category, t.account])].filter((d) => d && d !== (t.name || t.from));
  return (
    <Card>
      <Between>
        <View style={{ flex: 1 }}>
          <Txt bold lines={1}>{t.name || t.from}</Txt>
          <Txt kind="small" color="mutedText">{details.join(" · ")}</Txt>
        </View>
        {t.amount !== null ? <Txt amount color={t.direction === "in" ? "primary" : "destructive"}>{t.direction === "in" ? "+" : "-"}{formatNPR(t.amount)}</Txt> : null}
      </Between>
      {/* The message holds amounts too. */}
      {t.text && !amountsHidden() ? <Txt kind="small" color="mutedText">{t.text}</Txt> : null}
      {t.amount === null ? <Txt kind="small" color="warning">The amount is not clear from this message.</Txt> : null}
      {t.bill ? <Txt kind="small" color="primary">Looks like your bill {t.bill}. Adding it takes both off the list.</Txt> : null}
      {t.twin && !move ? <Txt kind="small" color="warning">{t.twin.from} told you about the same amount within 10 minutes{t.twin.waiting ? "" : ", and that one is added"}. Maybe it is the same payment.</Txt> : null}
      {move ? <Txt kind="small" color="warning">The same amount left {move.from} and reached {move.to}. Maybe you moved it yourself.</Txt> : null}
      {t.typed ? <Txt kind="small" color="warning">You already have an entry with this amount: {t.typed}.</Txt> : null}
      {move ? <Button small variant="secondary" title="Yes, I moved it myself" onPress={() => onError(change((db) => addAsMove(db, t, rates)))} /> : null}
      <Row style={{ flexWrap: "wrap", gap: 8 }}>
        {clear ? <Button small variant="secondary" title="Add" onPress={() => onError(change((db) => addChecked(db, t, [asEntry(t)], rates)))} /> : null}
        <Button small variant={clear || move ? "ghost" : "secondary"} title={clear ? "Change, then add" : "Fill in and add"} onPress={() => router.push({ pathname: "/entry", params: { check: t.id } })} />
        <Button small variant="ghost" title="Ignore" onPress={onDismiss} />
      </Row>
    </Card>
  );
}
