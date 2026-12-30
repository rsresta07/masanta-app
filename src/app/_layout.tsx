/**
 * The frame around every screen. Expo Router starts here.
 * `Stack` means screens slide over each other, and Back takes the top one off.
 */
import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router";
import { Stack } from "expo-router/stack";
import { StatusBar } from "expo-status-bar";
import { setBackgroundColorAsync } from "expo-system-ui";
import { useEffect } from "react";
import { AppState, useColorScheme, View } from "react-native";
import { EyeButton } from "@/components/EyeButton";
import { NavBar } from "@/components/NavBar";
import { LockCover } from "@/features/LockCover";
import { NoticeTaps } from "@/features/NoticeTaps";
import { Welcome } from "@/features/Welcome";
import { cameBack, loadLock, wentAway } from "@/lock";
import { canNotify, planSoon, startNotices } from "@/notices";
import { loadPreferences, wakeUp } from "@/store";
import { useColors } from "@/theme";
import { startWidgets, updateWidgets } from "@/widgets";

// Expo Router shows this when a screen throws.
export { Crash as ErrorBoundary } from "@/features/Crash";

loadPreferences();
loadLock();
startNotices();
startWidgets();

export default function RootLayout() {
  const c = useColors();
  const base = useColorScheme() === "dark" ? DarkTheme : DefaultTheme;

  useEffect(() => {
    const front = () => {
      cameBack();
      wakeUp();
      planSoon(); // another day may have started
      updateWidgets();
    };
    front();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") front();
      else if (state === "background") wentAway();
    });
    return () => sub.remove();
  }, []);

  // Behind everything the app draws. Android has white there, which shows in dark while pages slide.
  useEffect(() => void setBackgroundColorAsync(c.background), [c.background]);

  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, background: c.background, card: c.background, text: c.foreground, primary: c.primary, border: c.border } }}>
      <StatusBar style="auto" />
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <Stack screenOptions={{ headerShadowVisible: false, headerBackButtonDisplayMode: "minimal", headerTitleStyle: { fontSize: 18, fontWeight: "700" }, headerRight: () => <EyeButton /> }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="entry" options={{ presentation: "modal", title: "Add", headerRight: undefined }} />
          <Stack.Screen name="month/[id]" options={{ title: "Edit month", headerRight: undefined }} />
          <Stack.Screen name="forecast" options={{ title: "What you will likely spend it on" }} />
          <Stack.Screen name="guesses" options={{ title: "How good past guesses were" }} />
          <Stack.Screen name="months" options={{ title: "Past months" }} />
          <Stack.Screen name="captured" options={{ title: "Payments to check" }} />
          <Stack.Screen name="accounts" options={{ title: "Accounts" }} />
          <Stack.Screen name="account" options={{ title: "Add an account", headerRight: undefined }} />
          <Stack.Screen name="loans" options={{ title: "Lent and borrowed" }} />
          <Stack.Screen name="goals" options={{ title: "Goals" }} />
          <Stack.Screen name="insights" options={{ title: "Insights" }} />
          <Stack.Screen name="categories" options={{ title: "Categories" }} />
          <Stack.Screen name="bills" options={{ title: "Bills and limits" }} />
          <Stack.Screen name="planner" options={{ title: "Planner" }} />
          <Stack.Screen name="import" options={{ title: "Import from Cashew" }} />
          <Stack.Screen name="settings/index" options={{ title: "Settings" }} />
          <Stack.Screen name="settings/backup" options={{ title: "Backup" }} />
        </Stack>
      </View>
      <NavBar />
      {canNotify ? <NoticeTaps /> : null}
      <Welcome />
      <LockCover />
    </ThemeProvider>
  );
}
