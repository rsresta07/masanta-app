/** "Every 2 weeks": how often a custom rule comes back. */
import { AmountField } from "@/components/AmountField";
import { Chips, Labeled } from "@/components/ui";
import type { Custom, RepeatUnit } from "@/core/types";
import { parseAmount } from "@/lib/format";
import { REPEAT_UNITS } from "@/lib/repeat";

/** What the form holds while the number is being typed. */
export interface CustomDraft {
  every: string;
  unit: RepeatUnit;
}
export const FIRST_DRAFT: CustomDraft = { every: "2", unit: "week" };
/** `checkRule` says what is wrong with a number that does not fit. */
export const readDraft = (d: CustomDraft): Custom => ({ every: parseAmount(d.every), unit: d.unit });

export function CustomRepeat({ value, onChange }: { value: CustomDraft; onChange: (d: CustomDraft) => void }) {
  return (
    <>
      <AmountField label="Every how many?" value={value.every} onChangeText={(every) => onChange({ ...value, every })} />
      <Labeled label="Days, weeks, months or years?">
        <Chips options={REPEAT_UNITS} value={value.unit} onChange={(unit) => onChange({ ...value, unit })} />
      </Labeled>
    </>
  );
}
