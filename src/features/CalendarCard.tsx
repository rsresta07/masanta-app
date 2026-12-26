/** In Settings: whether a month is a Nepali or an English one. */
import { useState } from "react";
import { Card, Chips, confirm, Problem, Txt } from "@/components/ui";
import { calendar, type Calendar } from "@/core/bs";
import { changeCalendar } from "@/data/calendar";
import { change, useSetting } from "@/store";

const CALENDARS: { value: Calendar; label: string }[] = [
  { value: "nepali", label: "Nepali" },
  { value: "english", label: "English" },
];

export function CalendarCard({ onDone }: { onDone: (message: string) => void }) {
  useSetting("calendar"); // draws again when it changes
  const now = calendar();
  const [error, setError] = useState("");
  const pick = (to: Calendar) => {
    setError("");
    if (to === now) return;
    const name = to === "english" ? "English" : "Nepali";
    confirm(
      `Change to ${name} months?`,
      "All your months are worked out again. Entries go to the month of their date. Bills and totals without a date move with their month. What is left, your accounts and your goals stay the same. You can undo this once.",
      "Change",
      () => {
        const problem = change((db, at) => changeCalendar(db, to, at));
        setError(problem);
        if (!problem) onDone(`Your budget now runs by ${name} months.`);
      },
    );
  };
  return (
    <Card title="Months" note={now === "english" ? "Your budget runs from the 1st of January, February and so on." : "Your budget runs from the 1st of Baisakh, Jestha and so on."}>
      <Chips options={CALENDARS} value={now} onChange={pick} />
      <Problem text={error} />
      {now === "english" ? <Txt kind="small" color="mutedText">The website only knows Nepali months for now. Change back before you take a backup there.</Txt> : null}
    </Card>
  );
}
