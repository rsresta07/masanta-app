/** In Settings: where spending comes from, and setting up the reading of payments. */
import { useRouter } from "expo-router";
import { useState } from "react";
import { canCapture } from "@/capture";
import { canFindExports, mayReadDownloads, updateFromExports } from "@/cashewFolder";
import { Button, Card, Chips, confirm, Problem, Sheet, Txt } from "@/components/ui";
import { setSpendingSource, spendingSource, type SpendingSource } from "@/data/captured";
import { chosenParts } from "@/data/cashewSync";
import { getDb } from "@/data/phoneDb";
import { getSetting } from "@/data/schema";
import { change, refresh, useData } from "@/store";
import { CaptureSetup } from "./CaptureSetup";

const SOURCES: { value: SpendingSource; label: string }[] = [
  { value: "self", label: "I add it myself" },
  { value: "cashew", label: "From Cashew" },
  { value: "capture", label: "From payment notifications" },
];
const NOTE: Record<SpendingSource, string> = {
  self: "You type what you spend.",
  cashew: "New Cashew exports are brought in by themselves.",
  capture: "Your bank and wallet tell this phone what you paid. You check each payment before it counts.",
};

export const switchTo = (to: SpendingSource) => change((db, now) => setSpendingSource(db, to, now));

/** Going back to Cashew needs a warning when payments were added here meanwhile. */
export function switchToCashew(then: () => void) {
  if (spendingSource(getDb()) !== "capture") return then();
  confirm("Follow Cashew again?", "Payment notifications are no longer read. Months with entries you added here keep their figures and do not follow Cashew.", "Follow Cashew", then);
}

export function SourceCard() {
  const router = useRouter();
  const source = useData(spendingSource);
  const [error, setError] = useState("");
  const [moving, setMoving] = useState(false);

  const pick = (to: SpendingSource) => {
    setError("");
    if (to === source) return;
    if (to === "capture") {
      if (!canCapture) return setError("Reading payments needs the installed app on Android. It does not work in Expo Go or on an iPhone.");
      if (source === "cashew") return setMoving(true);
    }
    if (to !== "cashew") return setError(switchTo(to));
    if (!canFindExports()) return router.push("/import"); // it says there what is needed
    switchToCashew(() => {
      setError(switchTo("cashew"));
      router.push("/import");
    });
  };
  return (
    <Card title="How do you add your spending?" note={NOTE[source]}>
      <Chips wrap options={SOURCES} value={source} onChange={pick} />
      <Problem text={error} />
      <Txt kind="small" color="mutedText">You can always add an entry yourself as well.</Txt>
      {source === "capture" ? <CaptureSetup /> : null}
      <Sheet open={moving} onClose={() => setMoving(false)} title="Switching from Cashew">
        <Moving onDone={() => setMoving(false)} />
      </Sheet>
    </Card>
  );
}

/** The last export first, so that nothing between the two is missing. */
function Moving({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const go = () => {
    const problem = switchTo("capture");
    if (problem) setError(problem);
    else onDone();
  };
  const bringIn = async () => {
    if (!mayReadDownloads() || !chosenParts(getDb())) return setError("Cashew updates are not set up, so the export can't be found. Bring it in under Import from Cashew first, or switch without it.");
    setBusy(true);
    setError("");
    try {
      await updateFromExports();
      refresh();
      const problem = getSetting(getDb(), "cashew-problem");
      if (problem) setError(problem);
      else go();
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Txt>Export once more in Cashew, so everything up to now is in. From the moment you switch, only payments that come in after it are read, and Cashew exports are left alone.</Txt>
      <Txt color="mutedText">What came from Cashew stays here.</Txt>
      <Problem text={error} />
      <Button title={busy ? "Please wait..." : "Bring in the newest export and switch"} disabled={busy} onPress={() => void bringIn()} />
      <Button title="Switch without it" variant="secondary" disabled={busy} onPress={go} />
    </>
  );
}
