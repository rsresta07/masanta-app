/**
 * Covers the whole app while it is locked or not in front. The screens stay underneath, so a half-typed entry
 * is still there afterwards. Drawn once, in `app/_layout.tsx`.
 */
import { BackHandler, Modal, Platform, StyleSheet, View } from "react-native";
import { FullWindowOverlay } from "react-native-screens";
import { Lock } from "@/components/icons";
import { Button, Problem, Txt } from "@/components/ui";
import { unlock, useLock } from "@/lock";
import { space, tint, useColors } from "@/theme";

export function LockCover() {
  const c = useColors();
  const { locked, away, problem } = useLock();
  if (!locked && !away) return null;
  const cover = (
    <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, s.cover, { backgroundColor: c.background }]}>
      {locked ? (
        <>
          <View style={[s.icon, { backgroundColor: tint(c.primary, 0.15) }]}><Lock size={28} color={c.primary} /></View>
          <Txt kind="title">Masanta is locked</Txt>
          <Problem text={problem} />
          <Button title="Unlock" onPress={() => void unlock()} />
        </>
      ) : null}
    </View>
  );
  if (Platform.OS === "ios") return <FullWindowOverlay>{cover}</FullWindowOverlay>;
  if (Platform.OS === "web") return cover;
  // An open `Sheet` is a window of its own, above every view. Only a newer window covers it. The view under the
  // window hides the screens until it is there.
  return (
    <>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.background }]} />
      <Modal visible animationType="none" onRequestClose={() => BackHandler.exitApp()} statusBarTranslucent navigationBarTranslucent>{cover}</Modal>
    </>
  );
}

const s = StyleSheet.create({
  cover: { alignItems: "center", justifyContent: "center", padding: space.xl, gap: space.lg },
  icon: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" },
});
