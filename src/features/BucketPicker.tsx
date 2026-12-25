import { Chips } from "@/components/ui";
import { BUCKET_ORDER, bucketLabel } from "@/lib/buckets";

/** Needs, Wants, Savings. */
export function BucketPicker({ value, onChange, noSavings }: { value: string; onChange: (b: string) => void; noSavings?: boolean }) {
  const options = BUCKET_ORDER.filter((b) => !noSavings || b !== "Future You").map((b) => ({ value: b as string, label: bucketLabel(b) }));
  return <Chips options={options} value={value} onChange={onChange} />;
}
