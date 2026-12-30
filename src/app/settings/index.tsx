/** Every setting as one row that says how it is set, and unfolds under it. Only Backup is a page. `?open=lock` starts with one unfolded. */
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { Bell, CalendarDays, Coins, LayoutGrid, Lock, Palette, Receipt, Save, Trash2, type LucideIcon } from "@/components/icons";
import { Button, Card, Chips, confirm, FoldRow, LinkRow, Problem, Screen, Txt } from "@/components/ui";
import { calendar } from "@/core/bs";
import { keepSafetyCopy } from "@/data/cashewImport";
import { forgetCaptured, spendingSource } from "@/data/captured";
import { forgetCashew } from "@/data/cashewSync";
import { ensureMonths } from "@/data/months";
import { noticesOn } from "@/data/notices";
import { getDb } from "@/data/phoneDb";
import { ratesDate, refreshRates } from "@/data/rates";
import { clearAll } from "@/data/schema";
import { CalendarCard } from "@/features/CalendarCard";
import { LockCard } from "@/features/LockCard";
import { NoticesCard } from "@/features/NoticesCard";
import { SourceCard, SOURCES } from "@/features/SourceCard";
import { WidgetsCard } from "@/features/WidgetsCard";
import { formatShortDate } from "@/lib/format";
import { change, errorText, setTheme, useData, useSetting, wakeUp, type ThemeChoice } from "@/store";
import { space } from "@/theme";
import { hasWidgets } from "@/widgets";

/** The places that say how something went. */
type Spot = "calendar" | "rates" | "erase";
type Part = Spot | "colors" | "source" | "notices" | "widgets" | "lock";

const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: "system", label: "Like the phone" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export default function Settings() {
  const router = useRouter();
  const asked = useLocalSearchParams<{ open?: Part }>().open;
  const [open, setOpen] = useState<Part | null>(asked ?? null);
  const lock = useSetting("app-lock");
  const source = useData(spendingSource);
  const notices = useData(noticesOn);
  const theme = (useSetting("theme") || "system") as ThemeChoice;
  const rates = useData(ratesDate);
  const lastBackup = useSetting("last-backup");
  const [said, setSaid] = useState<{ at: Spot; ok?: string; problem?: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const refreshNow = async () => {
    setBusy(true);
    setSaid(null);
    try {
      await refreshRates(getDb(), new Date());
      wakeUp(); // a repeating entry may have waited for them
      setSaid({ at: "rates", ok: "The rates are up to date." });
    } catch (e) {
      setSaid({ at: "rates", problem: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  const finish = (at: Spot, problem: string, ok: string) => setSaid(problem ? { at, problem } : { at, ok });
  /** Next to the button that was tapped, in the same part. */
  const answer = (at: Spot) =>
    said?.at !== at ? null : said.problem ? <Problem text={said.problem} /> : <Txt bold color="primary">{said.ok}</Txt>;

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

  const fold = (part: Part, icon: LucideIcon, label: string, hint: string, body: ReactNode) => (
    <FoldRow icon={icon} label={label} hint={hint} open={open === part} onPress={() => { setSaid(null); setOpen(open === part ? null : part); }}>
      {body}
    </FoldRow>
  );
  return (
    <Screen>
      <Card title="The app" style={{ gap: space.xs }}>
        {fold("colors", Palette, "Colors", THEMES.find((t) => t.value === theme)?.label ?? "", <Chips wrap options={THEMES} value={theme} onChange={setTheme} />)}
        {fold("calendar", CalendarDays, "Months", calendar() === "english" ? "English months" : "Nepali months", <><CalendarCard onDone={(text) => finish("calendar", "", text)} />{answer("calendar")}</>)}
        {fold("source", Receipt, "Adding your spending", SOURCES.find((x) => x.value === source)?.label ?? "", <SourceCard />)}
        {fold("notices", Bell, "Notifications", notices ? "On" : "Off", <NoticesCard />)}
        {hasWidgets ? fold("widgets", LayoutGrid, "Widgets", "On your phone's home screen", <WidgetsCard />) : null}
      </Card>
      <Card title="Your data" style={{ gap: space.xs }}>
        {fold("lock", Lock, "App lock", lock === "1" ? "On" : lock === "lost" ? "Off, it needs a look" : "Off", <LockCard />)}
        <LinkRow icon={Save} label="Backup" hint={lastBackup ? `Last saved ${formatShortDate(lastBackup)}` : "None saved yet"} onPress={() => router.push("/settings/backup")} />
        {fold("rates", Coins, "Exchange rates", rates ? `Last refreshed ${formatShortDate(rates)}` : "For accounts in another currency", (
          <>
            <Txt color="mutedText">Only needed for accounts in another currency, such as USD. Refreshing them is the only thing the app itself uses the internet for. Nothing about you is sent.</Txt>
            <Button title={busy ? "Please wait..." : "Refresh rates"} disabled={busy} onPress={() => void refreshNow()} />
            {answer("rates")}
          </>
        ))}
        {fold("erase", Trash2, "Start over", "Erase everything on this phone", (
          <>
            <Txt color="mutedText">Deletes every month, entry and goal on this phone. Save a backup first.</Txt>
            <Button title="Erase all data" variant="danger" onPress={erase} />
            {answer("erase")}
          </>
        ))}
      </Card>
    </Screen>
  );
}
