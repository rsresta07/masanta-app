/** The bar at the bottom of every page, the same as the web app's on a phone. Drawn once, in `app/_layout.tsx`. */
import { usePathname, useRouter, type Href } from "expo-router";
import {
  ChartColumn, ChartPie, Compass, FileUp, History, House, HandCoins, Landmark, ListChecks, Menu, Plus, Receipt, Repeat, Settings, Tags, Target, type LucideIcon,
} from "./icons";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { tint, useColors } from "@/theme";
import { Sheet, Txt } from "./ui";

const HOME = { href: "/", label: "Home", icon: House } as const;
const TRANSACTIONS = { href: "/transactions", label: "Transactions", icon: Receipt } as const;
const BUDGET = { href: "/budget", label: "Budget", icon: ChartPie } as const;
const TABS: string[] = [HOME.href, TRANSACTIONS.href, BUDGET.href];

/** Every page that is not in the bar. A new page needs a line here to be reachable. */
const MORE: { href: Href & string; label: string; hint: string; icon: LucideIcon }[] = [
  { href: "/captured", label: "Payments to check", hint: "What your bank and wallet told you", icon: ListChecks },
  { href: "/accounts", label: "Accounts", hint: "What is in each, and your QR codes", icon: Landmark },
  { href: "/goals", label: "Goals", hint: "What you are saving for", icon: Target },
  { href: "/loans", label: "Lent and borrowed", hint: "Who owes you, and whom you owe", icon: HandCoins },
  { href: "/insights", label: "Insights", hint: "Charts of where money goes", icon: ChartColumn },
  { href: "/months", label: "Past months", hint: "See or fix earlier months", icon: History },
  { href: "/planner", label: "Planner", hint: "Upcoming bills, debts, net worth", icon: Compass },
  { href: "/bills", label: "Bills and limits", hint: "Rent, salary, and monthly limits", icon: Repeat },
  { href: "/categories", label: "Categories", hint: "Icons, colors and types", icon: Tags },
  { href: "/import", label: "Import from Cashew", hint: "Bring what you already wrote down there", icon: FileUp },
  { href: "/settings", label: "Settings", hint: "Lock, backup, notifications, widgets", icon: Settings },
];

export function NavBar() {
  const c = useColors();
  const router = useRouter();
  const path = usePathname();
  const { bottom } = useSafeAreaInsets();
  const [more, setMore] = useState(false);
  // Long forms use the whole screen; they are left with Save or Back.
  if (path === "/entry" || path.startsWith("/month/")) return null;

  // dismissTo closes any page lying on top, so the tabs never pile up behind Back.
  const tab = (t: typeof HOME | typeof TRANSACTIONS | typeof BUDGET) => <Item icon={t.icon} label={t.label} active={path === t.href} onPress={() => router.dismissTo(t.href)} />;
  return (
    <View style={{ flexDirection: "row", height: 64 + bottom, paddingBottom: bottom, backgroundColor: c.card }}>
      {tab(HOME)}
      {tab(TRANSACTIONS)}
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add spending or income"
          onPress={() => router.push("/entry")}
          style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, backgroundColor: c.primary, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.95 : 1 }] })}
        >
          <Plus size={24} color={c.onPrimary} />
        </Pressable>
      </View>
      {tab(BUDGET)}
      <Item icon={Menu} label="More" active={more || !TABS.includes(path)} onPress={() => setMore(true)} />

      <Sheet open={more} onClose={() => setMore(false)} title="More">
        <View>
          {MORE.map(({ href, label, hint, icon: Icon }) => (
            <Pressable
              key={href}
              accessibilityRole="button"
              accessibilityState={{ selected: path === href }}
              onPress={() => {
                setMore(false);
                if (path !== href) router.push(href);
              }}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 16, minHeight: 56, paddingHorizontal: 8, borderRadius: 12, backgroundColor: pressed ? c.muted : path === href ? tint(c.primary, 0.1) : undefined })}
            >
              <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: tint(c.primary, 0.15) }}>
                <Icon size={20} color={c.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Txt>{label}</Txt>
                <Txt kind="small" color="mutedText" lines={1}>{hint}</Txt>
              </View>
            </Pressable>
          ))}
        </View>
      </Sheet>
    </View>
  );
}

function Item({ icon: Icon, label, active, onPress }: { icon: LucideIcon; label: string; active: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={onPress} style={({ pressed }) => ({ flex: 1, alignItems: "center", justifyContent: "center", gap: 4, opacity: pressed ? 0.6 : 1 })}>
      <Icon size={20} color={active ? c.primary : c.mutedText} />
      <Txt color={active ? "primary" : "mutedText"} lines={1} style={{ fontSize: 11, fontWeight: "500" }}>{label}</Txt>
    </Pressable>
  );
}
