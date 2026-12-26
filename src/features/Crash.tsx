/** Shown instead of the app when a screen can't be drawn, so the app never just closes. */
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { getDb } from "@/data/phoneDb";
import { saveBackup } from "@/files";
import { mayOpen } from "@/lock";
import { radius, space, useColors } from "@/theme";

// Plain parts only: the usual ones read the database, which may be what failed.
export function Crash({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  const c = useColors();
  const [note, setNote] = useState("");
  const backUp = async () => {
    try {
      if (await mayOpen()) await saveBackup(getDb()); // this page is outside the lock's cover
    } catch {
      setNote("The backup could not be made.");
    }
  };
  const button = (title: string, onPress: () => void, bg: string, fg: string) => (
    <Pressable accessibilityRole="button" onPress={onPress} style={[s.button, { backgroundColor: bg }]}>
      <Text style={[s.label, { color: fg }]}>{title}</Text>
    </Pressable>
  );
  return (
    <View style={[s.page, { backgroundColor: c.background }]}>
      <Text style={[s.title, { color: c.foreground }]}>Something went wrong</Text>
      <Text style={[s.body, { color: c.foreground }]}>Your data is still on this phone. Try again, or save a backup first to be safe.</Text>
      {button("Try again", () => void retry(), c.primary, c.onPrimary)}
      {button("Save a backup", () => void backUp(), c.secondary, c.onSecondary)}
      {note ? <Text style={[s.body, { color: c.destructive }]}>{note}</Text> : null}
      <Text style={[s.small, { color: c.mutedText }]} selectable>{error.message}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, justifyContent: "center", padding: space.xl, gap: space.lg },
  title: { fontSize: 17, fontWeight: "700" },
  body: { fontSize: 15 },
  small: { fontSize: 13 },
  button: { minHeight: 48, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 16, fontWeight: "600" },
});
