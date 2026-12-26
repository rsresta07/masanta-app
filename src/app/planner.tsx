/** Six ways to look ahead or back. Each lives in `features/planner/`. */
import { useState } from "react";
import { Chips, Screen, Txt } from "@/components/ui";
import { CashFlow } from "@/features/planner/CashFlow";
import { Debts } from "@/features/planner/Debts";
import { NetWorth } from "@/features/planner/NetWorth";
import { Tags } from "@/features/planner/Tags";
import { WhatIf } from "@/features/planner/WhatIf";
import { Year } from "@/features/planner/Year";

const VIEWS = [
  { value: "cash", label: "Cash flow", about: "Your bills and income on their dates, and how much is left after each.", View: CashFlow },
  { value: "whatif", label: "What if", about: "What if you spent less? See how much sooner you reach a goal. Nothing is changed.", View: WhatIf },
  { value: "worth", label: "Net worth", about: "Your accounts and goals together, minus your debts, month by month.", View: NetWorth },
  { value: "debts", label: "Debts", about: "Loans with interest, and when they are paid off. Money between friends is under Lent and borrowed.", View: Debts },
  { value: "year", label: "Year", about: "A whole year added up.", View: Year },
  { value: "tags", label: "Tags", about: "What one event cost you, such as a trip or Dashain, across all categories.", View: Tags },
];

export default function Planner() {
  const [tab, setTab] = useState("cash");
  const { View, about } = VIEWS.find((v) => v.value === tab)!;
  return (
    <Screen>
      <Chips wrap options={VIEWS} value={tab} onChange={setTab} />
      <Txt kind="small" color="mutedText">{about}</Txt>
      <View />
    </Screen>
  );
}
