/** Cards on Home for things that need the person. Nothing is shown when all is well. */
import { useRouter } from "expo-router";
import { useState } from "react";
import { Button, Card, Problem, Txt } from "@/components/ui";
import { localISO } from "@/core/bs";
import { backupDue } from "@/data/backup";
import { getDb } from "@/data/phoneDb";
import { setSetting } from "@/data/schema";
import { saveBackup } from "@/files";
import { change, errorText, refresh, useData, useSetting } from "@/store";

/** Above the prediction, because the figures are not complete. */
export function WaitingEntry() {
  const router = useRouter();
  const due = useSetting("due-problem");
  if (!due) return null;
  return (
    <Card title="A repeating entry is waiting">
      <Txt>{due}</Txt>
      <Button small variant="secondary" title="Open Settings" onPress={() => router.push("/settings")} />
    </Card>
  );
}

/** Below the prediction: it can wait. */
export function BackupReminder() {
  const due = useData(backupDue);
  const [error, setError] = useState("");
  if (!due) return null;
  return (
    <Card title="Keep your data safe" note="Your entries are only on this phone. Keep a copy somewhere else, such as Drive.">
      <Button small variant="secondary" title="Save a backup" onPress={() => void saveBackup(getDb()).then(refresh, (e) => setError(errorText(e)))} />
      <Button small variant="ghost" title="Ask me next month" onPress={() => change((db, now) => void setSetting(db, "backup-later", localISO(now)))} />
      <Problem text={error} />
    </Card>
  );
}
