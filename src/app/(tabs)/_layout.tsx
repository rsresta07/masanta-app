/**
 * The pages in the bar. `Tabs` keeps each one as you left it, so the search on Transactions is still there
 * when you come back. The bar itself is our own `NavBar`, because it also shows on pages outside this folder.
 */
import { Tabs } from "expo-router/js-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EyeButton } from "@/components/EyeButton";

const BAR = 44; // low, because the bar below already says which page this is

export default function TabsLayout() {
  const { top } = useSafeAreaInsets();
  return (
    <Tabs
      tabBar={() => null}
      screenOptions={{ headerShadowVisible: false, headerStyle: { height: top + BAR }, headerTitleStyle: { fontSize: 18, fontWeight: "700" }, headerRight: () => <EyeButton />, headerRightContainerStyle: { paddingRight: 8 } }}
    >
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="transactions" options={{ title: "Transactions" }} />
      <Tabs.Screen name="budget" options={{ title: "Budget" }} />
      <Tabs.Screen name="more" options={{ title: "More" }} />
    </Tabs>
  );
}
