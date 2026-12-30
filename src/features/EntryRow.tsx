import { useRouter } from "expo-router";
import { ArrowRightLeft } from "@/components/icons";
import { Pressable, View } from "react-native";
import { CategoryIcon, Txt } from "@/components/ui";
import type { Entry } from "@/core/types";
import { formatDay, formatNPR, formatTime } from "@/lib/format";
import { loanIsOpen, loanState } from "@/lib/loans";
import { SAVINGS_BUCKET } from "@/lib/money";
import { useColors } from "@/theme";

/** One entry in a list. A tap opens it for editing. */
export function EntryRow({ entry: e, showDate, goalView, onOpen }: {
  entry: Entry;
  showDate?: boolean;
  /** Seen from its goal: + is money that went in. */
  goalView?: boolean;
  onOpen?: () => void;
}) {
  const c = useColors();
  const router = useRouter();
  const transfer = e.kind === "transfer";
  const saving = e.bucket === SAVINGS_BUCKET;
  const loan = e.kind === "lent" ? (e.amount < 0 ? "gave it back" : "lent") : e.kind === "borrowed" ? (e.amount < 0 ? "paid back" : "borrowed") : "";
  const details = [
    showDate && formatDay(e.date),
    transfer ? (e.account && e.to_account ? `${e.account} to ${e.to_account}` : e.account || e.to_account) : [loan, loanState(e, formatNPR)].filter(Boolean).join(", ") || (e.name !== e.category && !(goalView && saving) && e.category),
    !transfer && e.account && (saving ? (e.amount < 0 ? `to ${e.account}` : `from ${e.account}`) : e.account),
    saving && e.to_account && (e.amount < 0 ? `out of ${e.to_account}` : `kept in ${e.to_account}`),
    saving && !goalView && (e.amount < 0 ? "taken from savings" : "moved to savings"),
    !goalView && e.goal && `${e.kind === "income" ? "to" : "from"} ${e.goal}`,
    !e.linked && !loan && "not counted",
    formatTime(e.time),
    e.note,
  ].filter(Boolean);
  const plus = goalView ? (saving ? e.amount > 0 : e.kind === "income" || e.kind === "borrowed") : e.kind === "borrowed" ? e.amount > 0 : e.kind === "income" || e.amount < 0;
  // Moved, saved and lent money is still the person's, so it is neither green nor red. In a goal's own list it did go out.
  const out = !plus && (goalView || !(transfer || saving || loan));
  // A loan is blue while it is open and grey once settled.
  const color = loan ? (loanIsOpen(e) ? "loan" : "mutedText") : plus ? "primary" : out ? "destructive" : "mutedText";
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => { onOpen?.(); router.push({ pathname: "/entry", params: { id: e.id } }); }}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, borderRadius: 12, backgroundColor: pressed ? c.muted : undefined })}
    >
      {transfer ? (
        <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: c.muted }}>
          <ArrowRightLeft size={18} color={c.mutedText} />
        </View>
      ) : (
        <CategoryIcon name={loan ? "Loan" : e.category} />
      )}
      <View style={{ flex: 1 }}>
        <Txt lines={1}>{e.name}</Txt>
        {details.length ? <Txt kind="small" color="mutedText" lines={1}>{details.join(" · ")}</Txt> : null}
      </View>
      <Txt amount color={color}>{plus ? "+" : out ? "-" : ""}{formatNPR(Math.abs(e.amount))}</Txt>
    </Pressable>
  );
}
