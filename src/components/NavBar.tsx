/** The bar at the bottom of every page, the same as the web app's on a phone. Drawn once, in `app/_layout.tsx`. */
import { usePathname, useRouter } from "expo-router";
import { ChartPie, House, Menu, Plus, Receipt, type LucideIcon } from "./icons";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/theme";
import { Txt } from "./ui";

const HOME = { href: "/", label: "Home", icon: House } as const;
const TRANSACTIONS = { href: "/transactions", label: "Transactions", icon: Receipt } as const;
const BUDGET = { href: "/budget", label: "Budget", icon: ChartPie } as const;
const TABS: string[] = [HOME.href, TRANSACTIONS.href, BUDGET.href];

const MORE = { href: "/more", label: "More", icon: Menu } as const;

export function NavBar() {
  const c = useColors();
  const router = useRouter();
  const path = usePathname();
  const { bottom } = useSafeAreaInsets();
  // Long forms use the whole screen; they are left with Save or Back.
  if (path === "/entry" || path.startsWith("/month/")) return null;

  // dismissTo closes any page lying on top, so the tabs never pile up behind Back.
  const tab = (t: typeof HOME | typeof TRANSACTIONS | typeof BUDGET | typeof MORE, active = path === t.href) => <Item icon={t.icon} label={t.label} active={active} onPress={() => router.dismissTo(t.href)} />;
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
      {tab(MORE, !TABS.includes(path))}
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
