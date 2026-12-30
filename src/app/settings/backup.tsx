/** Saving everything to a file, bringing it back, and undoing the last big change. */
import { useState } from "react";
import { Button, Card, confirm, Problem, Screen, Txt } from "@/components/ui";
import { parseBackup, restoreBackup } from "@/data/backup";
import { keepSafetyCopy } from "@/data/cashewImport";
import { ensureMonths } from "@/data/months";
import { getDb } from "@/data/phoneDb";
import { getSetting } from "@/data/schema";
import { pickFile, saveBackup } from "@/files";
import { formatShortDate } from "@/lib/format";
import { change, errorText, refresh, useData, useSetting } from "@/store";

export default function Backup() {
  const last = useSetting("last-backup");
  const canUndo = useData((db) => getSetting(db, "safety-copy") !== "");
  const [said, setSaid] = useState<{ at: "file" | "undo"; ok?: string; problem?: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setSaid(null);
    try {
      await work();
    } catch (e) {
      setSaid({ at: "file", problem: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  /** Next to the button that was tapped. */
  const answer = (at: "file" | "undo") => (said?.at !== at ? null : said.problem ? <Problem text={said.problem} /> : <Txt bold color="primary">{said.ok}</Txt>);
  const finish = (at: "file" | "undo", problem: string, ok: string) => setSaid(problem ? { at, problem } : { at, ok });

  const backUp = () => run(() => saveBackup(getDb()).then(refresh));
  const restore = () =>
    run(async () => {
      const file = await pickFile();
      if (!file) return;
      const doc = parseBackup(new TextDecoder().decode(file));
      confirm("Replace everything on this phone?", `The backup has ${doc.months.length} months and ${doc.transactions.length} entries. You can undo this once.`, "Replace", () => {
        finish(
          "file",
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
        "undo",
        change((db, now) => {
          restoreBackup(db, parseBackup(getSetting(db, "safety-copy")), now);
          ensureMonths(db, now);
          db.run(`DELETE FROM settings WHERE key = 'safety-copy'`);
        }),
        "Your data is back.",
      ),
    );

  return (
    <Screen>
      <Card title="Keep a copy" note={last ? `Last saved ${formatShortDate(last)}` : "None saved yet"}>
        <Txt color="mutedText">Your data lives on this phone. If the phone is lost or the app is removed, a backup file is the sure way back.</Txt>
        <Button title="Save a backup" disabled={busy} onPress={() => void backUp()} />
      </Card>
      <Card title="Bring it back" note="Replaces everything on this phone. A file from the website works here too, and the other way round.">
        <Button title="Restore a backup" variant="secondary" disabled={busy} onPress={() => void restore()} />
        {answer("file")}
      </Card>
      {canUndo || said?.at === "undo" ? (
        <Card title="Undo the last big change" note="Did a restore, an erase, an import or a change of months go wrong? You can go back to how it was just before.">
          {canUndo ? <Button title="Undo" variant="secondary" onPress={undo} /> : null}
          {answer("undo")}
        </Card>
      ) : null}
    </Screen>
  );
}
