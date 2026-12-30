/** In Settings: adding widgets to the home screen, and whether they show amounts. */
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Button, Problem, Row, Select, Toggle, Txt } from "@/components/ui";
import { listGoals } from "@/data/goals";
import { listQrs } from "@/data/qrs";
import { setSetting } from "@/data/schema";
import { widgetGoal } from "@/data/widgets";
import { change, useData, useSetting } from "@/store";
import { addWidget, hasWidgets } from "@/widgets";

const WIDGETS = [
  { name: "add", label: "Quick add", hint: "Buttons to add spending or income" },
  { name: "month", label: "This month", hint: "How much of your money is spent" },
  { name: "goal", label: "Goal", hint: "How far one goal is" },
  { name: "qr", label: "My QR", hint: "Your QR codes, for people to pay you" },
] as const;

export function WidgetsCard() {
  const router = useRouter();
  const amounts = useSetting("widget-amounts") === "1";
  const chosen = useSetting("widget-goal");
  const goals = useData(listGoals);
  const noQr = useData((db) => !listQrs(db).some((q) => q.widget));
  const [error, setError] = useState("");
  if (!hasWidgets) return null;
  const set = (key: string, value: string) => setError(change((db) => void setSetting(db, key, value)));
  return (
    <>
      <Txt color="mutedText">Small parts of Masanta on your phone&apos;s home screen, so you need not open the app.</Txt>
      {WIDGETS.map((w) => (
        <Row key={w.name}>
          <View style={{ flex: 1 }}>
            <Txt>{w.label}</Txt>
            <Txt kind="small" color="mutedText">{w.hint}</Txt>
          </View>
          <Button small variant="secondary" title="Add" name={`Add the widget ${w.label}`} onPress={() => setError(addWidget(w.name) ? "" : "This phone can't add it from here. Hold an empty place on your home screen, then choose Widgets and Masanta.")} />
        </Row>
      ))}
      <Problem text={error} />
      {noQr ? (
        <>
          <Txt kind="small" color="mutedText">My QR is empty until you add a QR to an account and turn on &quot;Show in the My QR widget&quot; there.</Txt>
          <Button small variant="ghost" title="Open Accounts" onPress={() => router.push("/accounts")} />
        </>
      ) : null}
      <Toggle label="Show amounts in widgets" value={amounts} onChange={(on) => set("widget-amounts", on ? "1" : "")} />
      <Txt kind="small" color="mutedText">{amounts ? "Anyone who sees your home screen can read them, also while Masanta is locked." : "Without it, widgets show only a percentage."}</Txt>
      {goals.length > 1 ? <Select label="Which goal should the Goal widget show?" value={widgetGoal(goals, chosen)?.name ?? null} options={goals.map((g) => ({ value: g.name, label: g.name }))} onChange={(g) => set("widget-goal", g)} /> : null}
    </>
  );
}
