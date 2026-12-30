import { Chips, Labeled } from "@/components/ui";
import type { AccountBalance } from "@/core/types";
import { accountDetail } from "@/lib/currency";

/** The accounts in a row to swipe, each with all it holds. `none` offers to leave the account out. */
export function AccountStrip({ label, accounts, value, onChange, none }: { label: string; accounts: AccountBalance[]; value: string | null; onChange: (account: string) => void; none?: string }) {
  return (
    <Labeled label={label}>
      <Chips options={[...(none ? [{ value: "", label: none }] : []), ...accounts.map((a) => ({ value: a.account, label: a.account, detail: accountDetail(a) }))]} value={value} onChange={onChange} />
    </Labeled>
  );
}
