import { useRouter } from "expo-router";
import { useState } from "react";
import { Platform } from "react-native";
import { askToReadDownloads, canFindExports, mayReadDownloads, updateFromExports } from "@/cashewFolder";
import { Button, Card, confirm, Problem, Toggle, Txt } from "@/components/ui";
import { changedMonths, chosenParts, isAutoOn, lastExport } from "@/data/cashewSync";
import { formatShortDate } from "@/lib/format";
import { localISO } from "@/core/bs";
import { switchTo, switchToCashew } from "./SourceCard";
import { refresh, useData, useSetting } from "@/store";

function when(iso: string): string {
  const d = new Date(iso);
  const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const day = localISO(d);
  return `${day === localISO(new Date()) ? "today" : formatShortDate(day)} at ${time}`;
}
const names = (list: string[]) => (list.length > 3 ? `${list.length} months` : list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : list[0]);

/** What the updates are doing now; read again whenever the app comes to the front. */
const useUpdates = () =>
  useData((db) => ({ on: isAutoOn(db), allowed: mayReadDownloads(), checked: !!chosenParts(db), last: lastExport(db), changed: changedMonths(db) }));

/** Months that no longer follow Cashew, and the way back. */
function Changed({ months }: { months: string[] }) {
  const [busy, setBusy] = useState(false);
  if (!months.length) return null;
  const many = months.length > 1;
  const takeBack = () =>
    confirm("Use Cashew's figures again?", `What you added or changed here in ${names(months)} is replaced. You can undo this once, in Settings.`, "Use Cashew's", () => {
      setBusy(true);
      void updateFromExports(months).finally(() => {
        setBusy(false);
        refresh();
      });
    });
  return (
    <>
      <Txt color="warning">You changed {names(months)} here, so Cashew no longer updates {many ? "their" : "its"} totals.</Txt>
      <Button small variant="secondary" title={busy ? "Please wait..." : "Use Cashew's figures again"} disabled={busy} onPress={takeBack} />
    </>
  );
}

/** On the import page: the switch, and everything needed to get it going. `onFirst` opens the check of the newest export. */
export function CashewUpdates({ onFirst, busy }: { onFirst: () => void; busy: boolean }) {
  const u = useUpdates();
  const problem = useSetting("cashew-problem");
  if (Platform.OS !== "android") return null;
  if (!canFindExports()) {
    return <Card title="Bring in new exports by itself" note="The app can bring in new Cashew exports without being asked. That needs the installed app (not Expo Go) on Android 11 or newer." />;
  }
  const turn = (on: boolean) => {
    if (!on) return void switchTo("self");
    switchToCashew(() => {
      switchTo("cashew");
      if (!mayReadDownloads()) askToReadDownloads();
      else void updateFromExports().then(refresh);
    });
  };
  return (
    <Card title="Bring in new exports by itself" note="Keep using Cashew. When you want this app up to date, export the data file there. It is brought in the next time you open this app.">
      <Toggle label="Bring in new Cashew exports" value={u.on} onChange={turn} />
      {!u.on ? null : !u.allowed ? (
        <>
          <Txt>Cashew saves its exports in Downloads. Allow this app to read files there, then come back. It only looks for files whose name starts with &quot;cashew&quot;.</Txt>
          <Button title="Allow in the phone's settings" onPress={askToReadDownloads} />
        </>
      ) : !u.checked ? (
        <>
          <Txt>Check the first one yourself. After that it uses the choices you made.</Txt>
          <Button title={busy ? "Reading your file..." : "Check the newest export"} disabled={busy} onPress={onFirst} />
        </>
      ) : (
        <>
          <Txt kind="small" color="mutedText">{u.last ? `Last brought in ${when(u.last.at)}.` : "Waiting for the next export."}</Txt>
          <Problem text={problem} />
          <Changed months={u.changed} />
        </>
      )}
    </Card>
  );
}

/** On Home: one line that says how fresh the figures are, and more only when something needs a look. */
export function CashewNote() {
  const router = useRouter();
  const u = useUpdates();
  const problem = useSetting("cashew-problem");
  if (!u.on || !canFindExports()) return null;
  if (!u.allowed || !u.checked) {
    return (
      <Card title="Cashew updates are not ready yet">
        <Button small variant="secondary" title="Finish setting up" onPress={() => router.push("/import")} />
      </Card>
    );
  }
  if (problem || u.changed.length) {
    return (
      <Card title="Not all figures follow Cashew">
        <Problem text={problem} />
        <Changed months={u.changed} />
      </Card>
    );
  }
  return u.last ? <Txt kind="small" color="mutedText">From Cashew, brought in {when(u.last.at)}</Txt> : null;
}
