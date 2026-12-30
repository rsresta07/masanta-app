/** In a popup of Settings: the lock on the app, and how soon it locks. */
import { useState } from "react";
import { Chips, Labeled, Problem, Toggle, Txt } from "@/components/ui";
import { setSetting } from "@/data/schema";
import { LOCK_AFTER, lockAfter } from "@/lib/lock";
import { setLock } from "@/lock";
import { change, useSetting } from "@/store";

export function LockCard() {
  const lock = useSetting("app-lock");
  const after = lockAfter(useSetting("app-lock-after"));
  const [error, setError] = useState("");
  const on = lock === "1";
  return (
    <>
      <Txt color="mutedText">Opens only with your fingerprint, your face, or the phone&apos;s own PIN, pattern or password.</Txt>
      <Toggle label="Lock the app" value={on} onChange={(v) => void setLock(v).then(setError)} />
      <Problem text={error} />
      {lock === "lost" && !error ? <Txt kind="small" color="warning">The lock went off because the phone no longer has a screen lock. Set one in the phone&apos;s settings, then switch this on again.</Txt> : null}
      {on ? (
        <>
          <Labeled label="How soon after you leave the app?">
            <Chips wrap options={LOCK_AFTER} value={after} onChange={(v) => setError(change((db) => void setSetting(db, "app-lock-after", String(v))))} />
          </Labeled>
          <Txt kind="small" color="mutedText">Screenshots are blocked while the lock is on. Backup files are not locked: keep them somewhere safe.</Txt>
        </>
      ) : null}
    </>
  );
}
