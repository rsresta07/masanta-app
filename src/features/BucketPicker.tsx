import { Chips, Labeled } from "@/components/ui";
import { BUCKET_ORDER, bucketLabel } from "@/lib/buckets";

const HINT = "Needs are things you must pay for. Wants are nice to have.";

/** Needs, Wants, Savings. `bare` leaves the label out, for a page that explains them once. */
export function BucketPicker({ value, onChange, noSavings, bare }: { value: string; onChange: (b: string) => void; noSavings?: boolean; bare?: boolean }) {
  const options = BUCKET_ORDER.filter((b) => !noSavings || b !== "Future You").map((b) => ({ value: b as string, label: bucketLabel(b) }));
  const chips = <Chips options={options} value={value} onChange={onChange} />;
  return bare ? chips : <Labeled label="This counts as" hint={noSavings ? HINT : `${HINT} Savings are money you put away.`}>{chips}</Labeled>;
}
