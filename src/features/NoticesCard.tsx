/** In Settings: notifications, with a switch for each kind. */
import { useEffect, useState } from "react";
import { AppState, Linking, View } from "react-native";
import { Button, Card, Problem, Toggle, Txt } from "@/components/ui";
import { groupOn, NOTICE_GROUPS, noticesOn, setGroup } from "@/data/notices";
import { canNotify, mayNotify, turnNotices } from "@/notices";
import { change, useData } from "@/store";

export function NoticesCard() {
  const on = useData(noticesOn);
  const groups = useData((db) => NOTICE_GROUPS.map((g) => ({ ...g, on: groupOn(db, g.key) })));
  const [allowed, setAllowed] = useState(true);
  const [error, setError] = useState("");

  // The person may come back from the phone's settings with a different answer.
  useEffect(() => {
    const look = () => void mayNotify().then(setAllowed, console.error);
    look();
    const sub = AppState.addEventListener("change", (s) => s === "active" && look());
    return () => sub.remove();
  }, []);

  const turn = (v: boolean) =>
    void turnNotices(v).then((r) => {
      setError(r.problem);
      setAllowed(r.allowed);
    });
  return (
    <Card title="Notifications" note="Reminders made by this phone. They never show an amount.">
      <Toggle label="Send me notifications" value={on} onChange={turn} />
      <Problem text={error} />
      {on && !canNotify ? <Txt kind="small" color="mutedText">They only work on a phone, not in a browser.</Txt> : null}
      {on && !allowed ? (
        <>
          <Txt color="warning">The phone does not let Masanta send notifications.</Txt>
          <Button title="Allow in the phone's settings" onPress={() => void Linking.openSettings()} />
        </>
      ) : null}
      {on
        ? groups.map((g) => (
            <View key={g.key}>
              <Toggle label={g.label} value={g.on} onChange={(v) => setError(change((db) => setGroup(db, g.key, v)))} />
              <Txt kind="small" color="mutedText">{g.hint}</Txt>
            </View>
          ))
        : null}
    </Card>
  );
}
