import { View } from "react-native";
import Svg, { Line as SvgLine, Rect, Text as SvgText } from "react-native-svg";
import { useState } from "react";
import { formatCompact, formatNPR } from "@/lib/format";
import { useColors } from "@/theme";
import { Row, Txt } from "./ui";

export interface Series {
  label: string;
  color: string;
}
const HEIGHT = 180;
const LEFT = 40;
const BOTTOM = 22;

/**
 * Bars per month, side by side or stacked. Tap a month to read its numbers. With `picked` and `onPick` the page holds
 * the choice, so several charts can follow one month; -1 is a month the chart does not show.
 */
export function BarChart({ rows, series, stacked, picked, onPick }: { rows: { name: string; values: number[] }[]; series: Series[]; stacked?: boolean; picked?: number; onPick?: (index: number) => void }) {
  const c = useColors();
  const [width, setWidth] = useState(0);
  const [own, setOwn] = useState(rows.length - 1);
  const top = Math.max(1, ...rows.map((r) => (stacked ? r.values.reduce((s, v) => s + v, 0) : Math.max(...r.values))));
  const plot = HEIGHT - BOTTOM - 8;
  const y = (v: number) => 8 + plot - (v / top) * plot;
  const slot = (width - LEFT) / Math.max(1, rows.length);
  const bar = Math.min(stacked ? 24 : 14, (slot * 0.75) / (stacked ? 1 : series.length));
  const group = stacked ? bar : bar * series.length;
  const row = rows[Math.min(picked ?? own, rows.length - 1)];
  return (
    <View style={{ gap: 10 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 ? (
        <Svg width={width} height={HEIGHT}>
          {[0, 0.5, 1].map((f) => (
            <SvgLine key={f} x1={LEFT} x2={width} y1={y(top * f)} y2={y(top * f)} stroke={c.border} strokeWidth={1} />
          ))}
          {[0, 0.5, 1].map((f) => (
            <SvgText key={f} x={LEFT - 6} y={y(top * f) + 4} fontSize={11} fill={c.mutedText} textAnchor="end">{formatCompact(top * f)}</SvgText>
          ))}
          {rows.map((r, i) => {
            const x = LEFT + slot * i + (slot - group) / 2;
            let base = 0;
            return r.values.map((v, j) => {
              const from = stacked ? base : 0;
              base += v;
              return (
                <Rect key={`${r.name}-${j}`} x={stacked ? x : x + j * bar} y={y(from + v)} width={Math.max(1, bar - 1)} height={Math.max(0, y(from) - y(from + v))} rx={stacked ? 0 : 3} fill={series[j].color} opacity={!row || r === row ? 1 : 0.55} />
              );
            });
          })}
          {/* Four letters: Ashadh and Ashwin share three. */}
          {rows.map((r, i) => (
            <SvgText key={r.name} x={LEFT + slot * (i + 0.5)} y={HEIGHT - 6} fontSize={rows.length > 8 ? 9 : 11} fontWeight={r === row ? "700" : "400"} fill={r === row ? c.foreground : c.mutedText} textAnchor="middle">{r.name.slice(0, 4)}</SvgText>
          ))}
          {/* On top, so a whole column is easy to hit. */}
          {rows.map((r, i) => <Rect key={r.name} x={LEFT + slot * i} y={0} width={slot} height={HEIGHT} fill="transparent" onPress={() => (onPick ?? setOwn)(i)} />)}
        </Svg>
      ) : null}
      {row ? (
        <View style={{ gap: 4 }}>
          <Txt kind="small" bold>{row.name}</Txt>
          {series.map((s, j) => (
            <Row key={s.label} style={{ gap: 8 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: s.color }} />
              <Txt kind="small" color="mutedText" style={{ flex: 1 }}>{s.label}</Txt>
              <Txt kind="small" amount>{formatNPR(row.values[j])}</Txt>
            </Row>
          ))}
        </View>
      ) : null}
    </View>
  );
}
