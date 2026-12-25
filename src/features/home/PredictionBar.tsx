import { View } from "react-native";
import { formatAbout } from "@/lib/format";
import { tint, useColors } from "@/theme";

/** Where a figure should land: the likely range, the best guess, what is already spent and the budget line. */
export function PredictionBar({ low, high, likely, spent = 0, limit = 0 }: { low: number; high: number; likely: number; spent?: number; limit?: number }) {
  const c = useColors();
  const max = Math.max(high, likely, spent, limit, 1) * 1.05;
  const at = (v: number) => `${Math.min(100, Math.max(0, (v / max) * 100))}%` as const;
  const track = { position: "absolute", top: 4, height: 12, borderRadius: 6 } as const;
  return (
    <View accessible accessibilityLabel={`Likely ${formatAbout(likely)}, between ${formatAbout(low)} and ${formatAbout(high)}`} style={{ height: 20 }}>
      <View style={[track, { left: 0, right: 0, backgroundColor: c.muted }]} />
      <View style={[track, { left: at(low), width: at(high - low), backgroundColor: tint(c.primary, 0.3) }]} />
      {spent > 0 ? <View style={[track, { left: 0, width: at(spent), backgroundColor: c.primary }]} /> : null}
      <View style={{ position: "absolute", top: 0, height: 20, width: 9, marginLeft: -4, borderRadius: 5, left: at(likely), backgroundColor: c.primary, borderWidth: 1.5, borderColor: c.card }} />
      {limit > 0 ? <View style={{ position: "absolute", top: -2, height: 24, width: 2, left: at(limit), backgroundColor: c.foreground }} /> : null}
    </View>
  );
}
