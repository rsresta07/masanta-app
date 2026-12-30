/** Every past forecast next to what was really spent. Opened from Home. */
import { Card, Screen, Txt } from "@/components/ui";
import { GuessRows, pastGuesses } from "@/features/home/TrackRecord";
import { useWorkspace } from "@/store";

export default function Guesses() {
  const rows = pastGuesses(useWorkspace().prediction);
  return (
    <Screen>
      <Txt color="mutedText">What you spent each month, and what the forecast had said the month before.</Txt>
      {rows.length ? <Card><GuessRows rows={rows} /></Card> : <Txt color="mutedText">Nothing to compare yet. It starts after a few months.</Txt>}
    </Screen>
  );
}
