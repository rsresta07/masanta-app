/**
 * The three main pages. `Tabs` keeps each one as you left it, so the search on Transactions is still there
 * when you come back. The bar itself is our own `NavBar`, because it also shows on pages outside this folder.
 */
import { Tabs } from "expo-router/js-tabs";
import { EyeButton } from "@/components/EyeButton";

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={() => null}
      screenOptions={{ headerShadowVisible: false, headerTitleStyle: { fontSize: 18, fontWeight: "700" }, headerRight: () => <EyeButton />, headerRightContainerStyle: { paddingRight: 8 } }}
    >
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="transactions" options={{ title: "Transactions" }} />
      <Tabs.Screen name="budget" options={{ title: "Budget" }} />
    </Tabs>
  );
}
