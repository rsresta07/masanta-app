/** Look, months, lock, backup, exchange rates and starting over. */
import { useState } from "react";
import { Button, Card, Chips, confirm, Line, Problem, Screen, Txt } from "@/components/ui";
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
import { WidgetsCard } from "@/features/WidgetsCard";
import { pickFile, saveBackup } from "@/files";
import { formatShortDate } from "@/lib/format";
import { change, errorText, refresh, setTheme, useData, useSetting, wakeUp, type ThemeChoice } from "@/store";

/** The cards that say how something went. */
type Spot = "calendar" | "backup" | "rates" | "erase";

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
  const [said, setSaid] = useState<{ at: Spot; ok?: string; problem?: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (at: Spot, work: () => Promise<string | void>) => {
    setBusy(true);
    setSaid(null);
    try {
      const ok = await work();
      if (ok) setSaid({ at, ok });
    } catch (e) {
      setSaid({ at, problem: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  const finish = (at: Spot, problem: string, ok: string) => setSaid(problem ? { at, problem } : { at, ok });
  /** Next to the button that was tapped, or it would be out of sight on this long page. */
  const answer = (at: Spot) =>
    said?.at !== at ? null : said.problem ? <Problem text={said.problem} /> : <Txt bold color="primary">{said.ok}</Txt>;

  const backUp = () => run("backup", () => saveBackup(getDb()).then(refresh));
  const restore = () =>
    run("backup", async () => {
      const file = await pickFile();
      if (!file) return;
      const doc = parseBackup(new TextDecoder().decode(file));
      confirm("Replace everything on this phone?", `The backup has ${doc.months.length} months and ${doc.transactions.length} entries. You can undo this once.`, "Replace", () => {
        finish(
          "backup",
          change((db, now) => {
            keepSafetyCopy(db, now);
            restoreBackup(db, doc, now);
            ensureMonths(db, now);
          }),
          "Done. Everything from the backup is here.",
        );
      });
    });
  const undo = () =>
    confirm("Go back to how it was?", "Your data returns to just before the last replace, restore, erase or change of months. What you added since then is lost.", "Go back", () =>
      finish(
        "backup",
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
        "erase",
        change((db, now) => {
          keepSafetyCopy(db, now);
          db.tx(() => {
            clearAll(db, true);
            forgetCashew(db);
            forgetCaptured(db);
          });
          ensureMonths(db, now);
        }),
        "Everything is erased. You can still undo it under Backup.",
      ),
    );

  return (
    <Screen>
      <Card title="Colors"><Chips options={THEMES} value={theme} onChange={setTheme} /></Card>
      <CalendarCard onDone={(text) => finish("calendar", "", text)} />
      {answer("calendar")}
      <SourceCard />
      <LockCard />
      <NoticesCard />
      <WidgetsCard />
      <Card title="Backup" note={`Your data lives on this phone. If the phone is lost or the app is removed, a backup file is the sure way back. ${lastBackup ? `Last saved ${formatShortDate(lastBackup)}.` : "None saved yet."}`}>
        <Button title="Save a backup" disabled={busy} onPress={() => void backUp()} />
        <Button title="Restore a backup" variant="secondary" disabled={busy} onPress={() => void restore()} />
        {answer("backup")}
        <Txt kind="small" color="mutedText">A backup from the website works here too, and the other way round.</Txt>
        {canUndo ? (
          <>
            <Line />
            <Txt kind="small" color="mutedText">Did a restore, an erase, an import or a change of months go wrong? You can go back to how it was just before.</Txt>
            <Button title="Undo the last big change" variant="ghost" onPress={undo} />
          </>
        ) : null}
      </Card>
      <Card title="Exchange rates" note={`Only needed for accounts in another currency, such as USD. ${rates ? `Last refreshed ${formatShortDate(rates)}.` : ""}`}>
        <Button
          title={busy ? "Please wait..." : "Refresh rates"}
          variant="secondary"
          disabled={busy}
          onPress={() => void run("rates", async () => {
            await refreshRates(getDb(), new Date());
            wakeUp(); // a repeating entry may have waited for them
            return "The rates are up to date.";
          })}
        />
        {answer("rates")}
        <Txt kind="small" color="mutedText">Refreshing rates is the only thing the app itself uses the internet for. Nothing about you is sent.</Txt>
      </Card>
      <Card title="Start over" note="Deletes every month, entry and goal on this phone. Save a backup first.">
        <Button title="Erase all data" variant="danger" onPress={erase} />
        {answer("erase")}
      </Card>
    </Screen>
  );
}
