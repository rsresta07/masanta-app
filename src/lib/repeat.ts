import type { RecurringItem, RepeatUnit } from "../core/types";

export const REPEAT_UNITS: { value: RepeatUnit; label: string }[] = [
  { value: "day", label: "Days" },
  { value: "week", label: "Weeks" },
  { value: "month", label: "Months" },
  { value: "year", label: "Years" },
];

const NAMES = { weekly: "Weekly", monthly: "Monthly", quarterly: "Every 3 months", yearly: "Yearly" };

/** How often a rule comes back, for lists: "Monthly", "Every 2 weeks". */
export const repeatLabel = (r: Pick<RecurringItem, "frequency" | "every" | "unit">): string =>
  r.frequency !== "custom" ? (NAMES[r.frequency] ?? "Monthly") : r.every === 1 ? `Every ${r.unit}` : `Every ${r.every} ${r.unit}s`;
