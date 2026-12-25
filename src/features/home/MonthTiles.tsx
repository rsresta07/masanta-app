import { Pressable, View } from "react-native";
import { Row, Txt } from "@/components/ui";
import { formatAbout } from "@/lib/format";
import { radius, space, useColors } from "@/theme";

export type MonthView = "now" | "next";

/** Both predictions side by side; a tap picks the month shown below. */
export function MonthTiles({ view, onPick, now, next }: { view: MonthView; onPick: (v: MonthView) => void; now: { name: string; amount: number }; next: { name: string; amount: number } }) {
  const c = useColors();
  const tiles = [
    { key: "now" as const, label: "This month", ...now },
    { key: "next" as const, label: "Next month", ...next },
  ];
  return (
    <View style={{ gap: space.sm }}>
      <Txt color="mutedText">You&apos;ll likely spend</Txt>
      <Row>
        {tiles.map((t) => {
          const on = t.key === view;
          const soft = on ? { opacity: 0.85 } : undefined;
          const color = on ? "onPrimary" : "foreground";
          return (
            <Pressable
              key={t.key}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => onPick(t.key)}
              style={{ flex: 1, borderRadius: radius.card, padding: space.lg, gap: 2, backgroundColor: on ? c.primary : c.card }}
            >
              <Txt kind="small" color={color} style={soft}>{t.label}</Txt>
              <Txt amount color={color} lines={1} style={{ fontSize: 21 }}>{formatAbout(t.amount)}</Txt>
              <Txt kind="small" color={color} style={soft}>{t.name}</Txt>
            </Pressable>
          );
        })}
      </Row>
    </View>
  );
}
