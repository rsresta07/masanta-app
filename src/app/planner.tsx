/** Six ways to look ahead or back. Each lives in `features/planner/`. */
import { useState } from "react";
import { Chips, Screen } from "@/components/ui";
import { CashFlow } from "@/features/planner/CashFlow";
import { Debts } from "@/features/planner/Debts";
import { NetWorth } from "@/features/planner/NetWorth";
import { Tags } from "@/features/planner/Tags";
import { WhatIf } from "@/features/planner/WhatIf";
import { Year } from "@/features/planner/Year";

const VIEWS = [
  { value: "cash", label: "Cash flow", View: CashFlow },
  { value: "whatif", label: "What if", View: WhatIf },
  { value: "worth", label: "Net worth", View: NetWorth },
  { value: "debts", label: "Debts", View: Debts },
  { value: "year", label: "Year", View: Year },
  { value: "tags", label: "Tags", View: Tags },
];

export default function Planner() {
  const [tab, setTab] = useState("cash");
  const { View } = VIEWS.find((v) => v.value === tab)!;
  return (
    <Screen>
      <Chips options={VIEWS} value={tab} onChange={setTab} />
      <View />
    </Screen>
  );
}
