/**
 * The first start: asks for the three things that need the person's yes, one at a time. Each can be left for later
 * and changed in Settings. The setting `welcome` holds the question to ask, so an interruption goes on from there.
 */
import { useState } from "react";
import { BackHandler, Modal, Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { canCapture, mayReadPayments } from "@/capture";
import { Bell, Lock, Receipt, type LucideIcon } from "@/components/icons";
import { Button, Problem, Screen, Txt } from "@/components/ui";
import { captureSources, setSpendingSource } from "@/data/captured";
import { getDb } from "@/data/phoneDb";
import { getSetting, isCaptureOn, setSetting } from "@/data/schema";
import { setLock } from "@/lock";
import { turnNotices } from "@/notices";
import { change, useData, useSetting } from "@/store";
import { space, tint, useColors } from "@/theme";
import { CaptureSetup } from "./CaptureSetup";

type Step = "notices" | "lock" | "payments";
const ASK: Record<Step, { icon: LucideIcon; title: string; text: string; more: string; yes: string }> = {
  notices: {
    icon: Bell,
    title: "Can Masanta remind you?",
    text: "Before a bill is due, when your budget is almost used up, and when you forgot to add what you spent.",
    more: "Your phone will ask you to allow notifications. They never show an amount.",
    yes: "Yes, remind me",
  },
  lock: {
    icon: Lock,
    title: "Lock the app?",
    text: "Then only you can open Masanta, with your fingerprint, your face, or the PIN, pattern or password of this phone.",
    more: "There is no new password to remember.",
    yes: "Yes, lock it",
  },
  payments: {
    icon: Receipt,
    title: "Add your payments from notifications?",
    text: "Your bank and wallet tell you about each payment, in an SMS or a notification. Masanta can read those and prepare the entry, so you type less.",
    more: "You choose which banks and wallets, and check every payment before it counts. Nothing leaves this phone.",
    yes: "Yes, set it up",
  },
};
// Reading payments needs the installed app on Android.
const STEPS: Step[] = canCapture ? ["notices", "lock", "payments"] : ["notices", "lock"];

/** Drawn once, in `app/_layout.tsx`, under the lock's cover. */
export function Welcome() {
  const c = useColors();
  const at = useSetting("welcome");
  if (at === "done") return null;
  const step = STEPS.find((s) => s === at) ?? STEPS[0];
  const page = <Question key={step} step={step} />;
  if (Platform.OS === "web") return <View style={[StyleSheet.absoluteFill, { backgroundColor: c.background }]}>{page}</View>;
  // A window of its own, so that nothing behind it can be reached. The view hides the screens until it is there.
  return (
    <>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.background }]} />
      <Modal visible animationType="none" onRequestClose={() => BackHandler.exitApp()} statusBarTranslucent navigationBarTranslucent>{page}</Modal>
    </>
  );
}

function Question({ step }: { step: Step }) {
  const c = useColors();
  const { top, bottom } = useSafeAreaInsets();
  const setUp = useData((db) => step === "payments" && isCaptureOn(db), [step]);
  const ready = useData((db) => mayReadPayments() && captureSources(db).length > 0);
  const [problem, setProblem] = useState("");
  const [refused, setRefused] = useState(false);
  const [busy, setBusy] = useState(false);
  const n = STEPS.indexOf(step);
  const { icon: Icon, title, text, more, yes } = ASK[step];

  const next = () => setProblem(change((db) => void setSetting(db, "welcome", STEPS[n + 1] ?? "done")));
  const agree = async () => {
    setProblem("");
    if (step === "payments") return setProblem(change((db, now) => setSpendingSource(db, "capture", now)));
    setBusy(true);
    try {
      if (step === "lock") {
        const wrong = await setLock(true);
        if (wrong) setProblem(wrong);
        else if (getSetting(getDb(), "app-lock") === "1") next(); // else the person closed the phone's question
        return;
      }
      const { problem: wrong, allowed } = await turnNotices(true);
      if (wrong) setProblem(wrong);
      else if (allowed) next();
      else setRefused(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, paddingTop: top, backgroundColor: c.background }}>
      <Screen>
        {n === 0 ? (
          <View style={{ gap: space.xs }}>
            <Txt kind="title">Welcome to Masanta</Txt>
            <Txt color="mutedText">{STEPS.length === 3 ? "Three" : "Two"} short questions first. You can change each answer later in Settings.</Txt>
          </View>
        ) : null}
        <Txt kind="small" color="mutedText">Question {n + 1} of {STEPS.length}</Txt>
        <View style={[s.icon, { backgroundColor: tint(c.primary, 0.15) }]}><Icon size={28} color={c.primary} /></View>
        <Txt kind="title">{setUp ? "Set up your banks and wallets" : title}</Txt>
        {setUp ? <CaptureSetup /> : (
          <>
            <Txt>{text}</Txt>
            <Txt color="mutedText">{more}</Txt>
          </>
        )}
      </Screen>
      <View style={{ padding: space.lg, paddingBottom: bottom + space.lg, gap: space.sm }}>
        <Problem text={problem} />
        {refused ? <Txt kind="small" color="warning">The phone does not allow notifications for Masanta. You can allow them later: Settings, Notifications.</Txt> : null}
        {setUp ? (
          <Button title={ready ? "Done" : "Finish later in Settings"} variant={ready ? "primary" : "secondary"} onPress={next} />
        ) : refused ? (
          <Button title="Continue" onPress={next} />
        ) : (
          <>
            <Button title={yes} disabled={busy} onPress={() => void agree()} />
            <Button title="Not now" variant="ghost" disabled={busy} onPress={next} />
          </>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({ icon: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" } });
