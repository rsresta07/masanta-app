/** Look, months, lock, backup, exchange rates and starting over. */
import { useState } from "react";
import { Button, Card, Chips, confirm, Problem, Screen, Txt } from "@/components/ui";
import { parseBackup, restoreBackup } from "@/data/backup";
import { keepSafetyCopy } from "@/data/cashewImport";
import { forgetCaptured } from "@/data/captured";
import { forgetCashew } from "@/data/cashewSync";
import { ensureMonths } from "@/data/months";
import { getDb } from "@/data/phoneDb";
import { ratesDate, refreshRates } from "@/data/rates";
import { clearAll, getSetting } from "@/data/schema";
import { CalendarCard } from "@/features/CalendarCard";
import { LockCard } from "@/features/LockCard";
import { NoticesCard } from "@/features/NoticesCard";
import { SourceCard } from "@/features/SourceCard";
import { pickFile, saveBackup } from "@/files";
import { formatShortDate } from "@/lib/format";
import { change, errorText, refresh, setTheme, useData, useSetting, wakeUp, type ThemeChoice } from "@/store";

const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: "system", label: "Like the phone" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export default function Settings() {
  const theme = (useSetting("theme") || "system") as ThemeChoice;
  const rates = useData(ratesDate);
  const lastBackup = useSetting("last-backup");
  const canUndo = useData((db) => getSetting(db, "safety-copy") !== "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<string | void>) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      setMessage((await work()) || "");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const finish = (problem: string, ok: string) => {
    setError(problem);
    setMessage(problem ? "" : ok);
  };

  const backUp = () => run(() => saveBackup(getDb()).then(refresh));
  const restore = () =>
    run(async () => {
      const file = await pickFile();
      if (!file) return;
      const doc = parseBackup(new TextDecoder().decode(file));
      confirm("Replace everything on this phone?", `The backup has ${doc.months.length} months and ${doc.transactions.length} entries. You can undo this once.`, "Replace", () => {
        finish(
          change((db, now) => {
            keepSafetyCopy(db, now);
            restoreBackup(db, doc, now);
            ensureMonths(db, now);
          }),
          "The backup is in.",
        );
      });
    });
  const undo = () =>
    confirm("Go back to how it was?", "Your data returns to just before the last replace, restore, erase or change of months. What you added since then is lost.", "Go back", () =>
      finish(
        change((db, now) => {
          restoreBackup(db, parseBackup(getSetting(db, "safety-copy")), now);
          ensureMonths(db, now);
          db.run(`DELETE FROM settings WHERE key = 'safety-copy'`);
        }),
        "Your data is back.",
      ),
    );
  const erase = () =>
    confirm("Erase all your data?", "Every month, entry and goal on this phone. You can undo this once.", "Erase", () =>
      finish(
        change((db, now) => {
          keepSafetyCopy(db, now);
          db.tx(() => {
            clearAll(db, true);
            forgetCashew(db);
            forgetCaptured(db);
          });
          ensureMonths(db, now);
        }),
        "Everything is erased.",
      ),
    );

  return (
    <Screen>
      {message ? <Txt bold color="primary">{message}</Txt> : null}
      <Problem text={error} />
      <Card title="Theme"><Chips options={THEMES} value={theme} onChange={setTheme} /></Card>
      <CalendarCard onDone={(text) => finish("", text)} />
      <SourceCard />
      <LockCard />
      <NoticesCard />
      <Card title="Backup" note={`Your data lives on this phone. If the phone is lost or the app is removed, a backup file is the sure way back. ${lastBackup ? `Last saved ${formatShortDate(lastBackup)}.` : "None saved yet."}`}>
        <Button title="Save a backup" disabled={busy} onPress={() => void backUp()} />
        <Button title="Restore a backup" variant="secondary" disabled={busy} onPress={() => void restore()} />
        <Txt kind="small" color="mutedText">Backups from the web app work here too, and the other way round.</Txt>
        {canUndo ? <Button title="Undo the last big change" variant="ghost" onPress={undo} /> : null}
      </Card>
      <Card title="Exchange rates" note={rates ? `From ${formatShortDate(rates)}` : "Only needed for accounts in another currency."}>
        <Button
          title={busy ? "Please wait..." : "Refresh rates"}
          variant="secondary"
          disabled={busy}
          onPress={() => void run(async () => {
            await refreshRates(getDb(), new Date());
            wakeUp(); // a repeating entry may have waited for them
            return "The rates are up to date.";
          })}
        />
        <Txt kind="small" color="mutedText">Refreshing rates is the only thing the app itself uses the internet for. Nothing about you is sent.</Txt>
      </Card>
      <Card title="Start over"><Button title="Erase all data" variant="danger" onPress={erase} /></Card>
    </Screen>
  );
}
