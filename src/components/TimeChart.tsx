import { useState } from "react";
import { PanResponder, View } from "react-native";
import Svg, { Circle, Line as SvgLine, Path, Rect, Text as SvgText } from "react-native-svg";
import { formatCompact } from "@/lib/format";
import type { GraphKind } from "@/lib/graph";
import { tint, useColors } from "@/theme";

const HEIGHT = 170;
const LEFT = 44;
const RIGHT = 8;
const TOP = 10;
const BOTTOM = 22;

/** Round figures around the values. A line may start above 0 when all values lie far above it; what is filled never does. */
function scale(values: number[], filled: boolean): number[] {
  const high = Math.max(...values);
  const low = Math.min(...values);
  const from = !filled && low > 0 && low > high / 2 ? low : Math.min(0, low);
  const rough = (Math.max(high, from + 1) - from) / 3 || 1;
  const ten = 10 ** Math.floor(Math.log10(rough));
  const step = ten * ([1, 2, 5].find((n) => n * ten >= rough) ?? 10);
  const ticks = [Math.floor(from / step) * step];
  while (ticks[ticks.length - 1] < high) ticks.push(ticks[ticks.length - 1] + step);
  return ticks.length > 1 ? ticks : [ticks[0], ticks[0] + step];
}

/** One amount over time, as a line, a filled line or bars. A finger on it, or moved along it, picks a point: `onPick` gets its place in `values`. */
export function TimeChart({ kind, values, picked, onPick, onLeave, labels, pickedLabel, summary }: { kind: GraphKind; values: number[]; picked: number; onPick: (i: number) => void; /** The touch turned out to scroll the page. */ onLeave: () => void; /** Under the first, middle and last point. */ labels: [string, string, string]; /** Under the picked point, in place of the three. */ pickedLabel?: string; /** For screen readers. */ summary: string }) {
  const c = useColors();
  const [width, setWidth] = useState(0);
  const ticks = scale(values, kind !== "line");
  const [low, high] = [ticks[0], ticks[ticks.length - 1]];
  const plot = Math.max(1, width - LEFT - RIGHT);
  const last = Math.max(1, values.length - 1);
  const slot = plot / values.length;
  // Bars stand in the middle of their part, so the first and last one fit whole.
  const x = (i: number) => LEFT + (kind === "bars" ? (i + 0.5) * slot : (i / last) * plot);
  const y = (v: number) => TOP + (1 - (v - low) / (high - low)) * (HEIGHT - TOP - BOTTOM);
  const at = (px: number) => onPick(Math.max(0, Math.min(values.length - 1, kind === "bars" ? Math.floor((px - LEFT) / slot) : Math.round(((px - LEFT) / plot) * last))));
  const path = kind === "bars" ? "" : values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  const touch = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    // Sideways is for the line; up and down still scrolls the page.
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderGrant: (e) => at(e.nativeEvent.locationX),
    onPanResponderMove: (e) => at(e.nativeEvent.locationX),
    onPanResponderTerminate: onLeave,
  });
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={summary} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} {...touch.panHandlers}>
      <View pointerEvents="none" style={{ height: HEIGHT }}>
        {width > 0 ? (
          <Svg width={width} height={HEIGHT}>
            {ticks.map((t) => <SvgLine key={t} x1={LEFT} x2={width} y1={y(t)} y2={y(t)} stroke={c.border} strokeWidth={1} />)}
            {ticks.map((t) => <SvgText key={t} x={LEFT - 6} y={y(t) + 4} fontSize={11} fill={c.mutedText} textAnchor="end">{formatCompact(t)}</SvgText>)}
            {kind === "bars" ? values.map((v, i) => (
              <Rect key={i} x={x(i) - (slot * 0.7) / 2} width={slot * 0.7} y={Math.min(y(0), y(v))} height={Math.abs(y(v) - y(0))} rx={Math.min(3, slot * 0.2)} fill={c.primary} opacity={i === picked ? 1 : 0.5} />
            )) : (
              <>
                {kind === "area" ? <Path d={`${path}L${x(last).toFixed(1)} ${y(0)}L${x(0)} ${y(0)}Z`} fill={tint(c.primary, 0.18)} /> : null}
                <SvgLine x1={x(picked)} x2={x(picked)} y1={TOP} y2={HEIGHT - BOTTOM} stroke={c.mutedText} strokeWidth={1} />
                <Path d={path} stroke={c.primary} strokeWidth={2} strokeLinejoin="round" fill="none" />
                <Circle cx={x(picked)} cy={y(values[picked])} r={5} fill={c.primary} stroke={c.card} strokeWidth={2} />
              </>
            )}
            {pickedLabel ? (
              <SvgText x={Math.max(LEFT + 45, Math.min(width - RIGHT - 45, x(picked)))} y={HEIGHT - 5} fontSize={11} fontWeight="700" fill={c.foreground} textAnchor="middle">{pickedLabel}</SvgText>
            ) : (
              labels.map((l, i) => <SvgText key={i} x={[LEFT, LEFT + plot / 2, width - RIGHT][i]} y={HEIGHT - 5} fontSize={11} fill={c.mutedText} textAnchor={(["start", "middle", "end"] as const)[i]}>{l}</SvgText>)
            )}
          </Svg>
        ) : null}
      </View>
    </View>
  );
}
