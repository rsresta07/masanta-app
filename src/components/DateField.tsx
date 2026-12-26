/** A date field with a calendar of the chosen months, and the day in the other calendar small. Like the number pad it opens in the form, under the field. */
import { Check, ChevronLeft, ChevronRight } from "./icons";
import { use, useRef, useState, type ComponentRef } from "react";
import { Keyboard, Pressable, StyleSheet, Text, View } from "react-native";
import { bsYear, calendar, dayOfMonth, isDate, localDay, monthDays, monthLabel, monthOfDay, monthRange, toDay, toISO, weekday } from "@/core/bs";
import { formatDay, formatShortDate } from "@/lib/format";
import { radius, space, tint, useColors } from "@/theme";
import { AroundContext, Between, Button, IconButton, Txt } from "./ui";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function DateField({ label, value, onChange, optional }: { label: string; value: string; onChange: (iso: string) => void; optional?: boolean }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const day = isDate(value) ? toDay(value) : null;
  return (
    <View style={{ gap: space.xs }}>
      <Txt kind="small" color="mutedText">{label}</Txt>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${day === null ? "none" : `${inWords(day)}, ${formatDay(value)}`}`}
        accessibilityState={{ expanded: open }}
        onPress={() => { Keyboard.dismiss(); setOpen(!open); }}
        style={[s.field, { borderColor: open ? c.primary : c.input, backgroundColor: c.background }]}
      >
        {day === null ? <Txt color="mutedText">No date</Txt> : (
          <>
            <Txt lines={1} style={{ flex: 1 }}>{inWords(day)}</Txt>
            <Txt kind="small" color="mutedText">{calendar() === "english" ? inWords(day, "nepali") : formatDay(value)}</Txt>
          </>
        )}
      </Pressable>
      {open ? <Calendar picked={day} onPick={(d) => { onChange(toISO(d)); setOpen(false); }} /> : null}
      {optional && value ? <Button small variant="ghost" title="Remove date" onPress={() => { onChange(""); setOpen(false); }} /> : null}
    </View>
  );
}

const inWords = (day: number, cal = calendar()) => `${dayOfMonth(day, cal)} ${monthLabel(monthOfDay(day, cal), cal)}`;

/** One month. The small number in each square is the day in the other calendar. */
function Calendar({ picked, onPick }: { picked: number | null; onPick: (day: number) => void }) {
  const c = useColors();
  const around = use(AroundContext);
  const box = useRef<ComponentRef<typeof View>>(null);
  const today = localDay(new Date());
  const [month, setMonth] = useState(monthOfDay(picked ?? today));
  const [first, last] = monthRange(month);
  const blanks = weekday(first);
  const cells = Array.from({ length: Math.ceil((blanks + monthDays(month)) / 7) * 7 }, (_, i) => first + i - blanks);
  const other = calendar() === "english" ? "nepali" : "english";
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  return (
    <View ref={box} onLayout={() => around?.reveal(box.current)} style={{ gap: space.xs, paddingTop: space.xs }}>
      <Between>
        <IconButton icon={ChevronLeft} label="Earlier month" color="foreground" onPress={() => setMonth(month - 1)} />
        <View style={{ alignItems: "center", flex: 1 }}>
          <Txt bold>{monthLabel(month)}</Txt>
          <Txt kind="small" color="mutedText">{other === "english" ? `${formatShortDate(toISO(first))} to ${formatShortDate(toISO(last))}` : `${inWords(first, other)} to ${inWords(last, other)}`}</Txt>
        </View>
        <IconButton icon={ChevronRight} label="Later month" color="foreground" onPress={() => setMonth(month + 1)} />
      </Between>
      <View style={s.week}>
        {WEEKDAYS.map((d) => <Text key={d} maxFontSizeMultiplier={1.3} style={[s.weekday, { color: c.mutedText }]}>{d}</Text>)}
      </View>
      {weeks.map((week) => (
        <View key={week[0]} style={s.week}>
          {week.map((d) => {
            if (d < first || d > last) return <View key={d} style={s.day} />;
            const on = d === picked;
            const color = on ? c.onPrimary : c.foreground;
            return (
              <Pressable
                key={d}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${inWords(d)}, ${formatShortDate(toISO(d))}${d === today ? ", today" : ""}`}
                onPress={() => onPick(d)}
                style={({ pressed }) => [s.day, { backgroundColor: on ? c.primary : pressed ? tint(c.primary, 0.12) : undefined, borderColor: d === today ? c.primary : "transparent" }]}
              >
                <Text maxFontSizeMultiplier={1.2} style={{ fontSize: 16, fontWeight: "600", color }}>{dayOfMonth(d)}</Text>
                <Text maxFontSizeMultiplier={1.2} style={{ fontSize: 10, color: on ? c.onPrimary : c.mutedText }}>{dayOfMonth(d, other)}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
      <Button small variant="ghost" icon={Check} title={`Today, ${inWords(today).replace(` ${bsYear(monthOfDay(today))}`, "")}`} onPress={() => onPick(today)} />
    </View>
  );
}

const s = StyleSheet.create({
  field: { minHeight: 46, borderWidth: 1, borderRadius: radius.input, paddingHorizontal: space.md, flexDirection: "row", alignItems: "center", gap: space.sm },
  week: { flexDirection: "row", gap: 2 },
  weekday: { flex: 1, textAlign: "center", fontSize: 12 },
  day: { flex: 1, height: 44, borderRadius: radius.input, borderWidth: 1, borderColor: "transparent", alignItems: "center", justifyContent: "center" },
});
