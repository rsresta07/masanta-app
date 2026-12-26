/** Cards on Home for things that need the person. Nothing is shown when all is well. */
import { useRouter } from "expo-router";
import { useState } from "react";
import { Button, Card, Problem, Txt } from "@/components/ui";
import { localISO } from "@/core/bs";
import { canCapture, mayReadPayments } from "@/capture";
import { backupDue } from "@/data/backup";
import { captureSources, countToCheck } from "@/data/captured";
import { getDb } from "@/data/phoneDb";
import { isCaptureOn, setSetting } from "@/data/schema";
import { saveBackup } from "@/files";
import { change, errorText, refresh, useData, useSetting } from "@/store";

/** Above the prediction, because the figures are not complete. */
export function WaitingEntry() {
  const router = useRouter();
  const due = useSetting("due-problem");
  if (!due) return null;
  return (
    <Card title="Something that repeats was not added">
      <Txt>{due}</Txt>
      <Button small variant="secondary" title="Open Settings" onPress={() => router.push("/settings")} />
    </Card>
  );
}

/** Also above the prediction: what waits here is not counted yet. */
export function PaymentsToCheck() {
  const router = useRouter();
  const n = useData(countToCheck);
  const notReady = useData((db) => canCapture && isCaptureOn(db) && (!mayReadPayments() || !captureSources(db).length));
  if (notReady) {
    return (
      <Card title="Payments are not read yet">
        <Button small variant="secondary" title="Finish setting up" onPress={() => router.push("/settings")} />
      </Card>
    );
  }
  if (!n) return null;
  return (
    <Card title={n === 1 ? "1 payment to check" : `${n} payments to check`} note="They do not count until you add them.">
      <Button small variant="secondary" title="Check now" onPress={() => router.push("/captured")} />
    </Card>
  );
}

/** The lock can't work without the phone's own, so it went off. The person should not find out by accident. */
export function LockLost() {
  const router = useRouter();
  if (useSetting("app-lock") !== "lost") return null;
  return (
    <Card title="The app is no longer locked">
      <Txt>The phone has no screen lock any more, and the app uses that one.</Txt>
      <Button small variant="secondary" title="Open Settings" onPress={() => router.push("/settings")} />
      <Button small variant="ghost" title="Leave it off" onPress={() => change((db) => void setSetting(db, "app-lock", ""))} />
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
