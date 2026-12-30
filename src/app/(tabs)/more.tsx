/** Every page that is not in the bar. A new page needs a line here to be reachable. */
import { useRouter, type Href } from "expo-router";
import { View } from "react-native";
import {
  ChartColumn, Compass, FileUp, HandCoins, History, Landmark, ListChecks, Repeat, Settings, Tags, Target, type LucideIcon,
} from "@/components/icons";
import { Card, LinkRow, Screen } from "@/components/ui";
import { space } from "@/theme";

const GROUPS: { title: string; pages: { href: Href & string; label: string; hint: string; icon: LucideIcon }[] }[] = [
  {
    title: "Your money",
    pages: [
      { href: "/accounts", label: "Accounts", hint: "What is in each, and your QR codes", icon: Landmark },
      { href: "/goals", label: "Goals", hint: "What you are saving for", icon: Target },
      { href: "/loans", label: "Lent and borrowed", hint: "Who owes you, and whom you owe", icon: HandCoins },
      { href: "/captured", label: "Payments to check", hint: "What your bank and wallet told you", icon: ListChecks },
    ],
  },
  {
    title: "Look back and ahead",
    pages: [
      { href: "/insights", label: "Insights", hint: "Charts of where money goes", icon: ChartColumn },
      { href: "/months", label: "Past months", hint: "See or fix earlier months", icon: History },
      { href: "/planner", label: "Planner", hint: "Upcoming bills, debts, net worth", icon: Compass },
    ],
  },
  {
    title: "Set up",
    pages: [
      { href: "/bills", label: "Bills and limits", hint: "Rent, salary, and monthly limits", icon: Repeat },
      { href: "/categories", label: "Categories", hint: "Icons, colors and types", icon: Tags },
      { href: "/import", label: "Import from Cashew", hint: "Bring what you wrote down there", icon: FileUp },
      { href: "/settings", label: "Settings", hint: "Lock, backup, notifications, widgets", icon: Settings },
    ],
  },
];

export default function More() {
  const router = useRouter();
  return (
    <Screen>
      {GROUPS.map(({ title, pages }) => (
        <Card key={title} title={title}>
          <View style={{ gap: space.xs }}>
            {pages.map(({ href, label, hint, icon }) => (
              <LinkRow key={href} icon={icon} label={label} hint={hint} onPress={() => router.push(href)} />
            ))}
          </View>
        </Card>
      ))}
    </Screen>
  );
}
