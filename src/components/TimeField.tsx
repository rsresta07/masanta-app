/** A time of day. Like the date it opens in the form, under the field: morning or afternoon, hour and minute, each a row to swipe. */
import { use, useRef, useState, type ComponentRef } from "react";
import { Keyboard, Pressable, View } from "react-native";
import { formatTime } from "@/lib/format";
import { space } from "@/theme";
import { Clock } from "./icons";
import { AroundContext, Chips, FieldInside, Labeled, Txt, useFieldBox } from "./ui";

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const two = (n: number) => String(n).padStart(2, "0");

export function TimeField({ label, value, onChange }: { label: string; /** HH:MM, or empty. */ value: string; onChange: (time: string) => void }) {
  const field = useFieldBox();
  const around = use(AroundContext);
  const box = useRef<ComponentRef<typeof View>>(null);
  const [open, setOpen] = useState(false);
  const [hour, minute] = value ? value.split(":").map(Number) : [12, 0];
  const minutes = [...new Set([...Array.from({ length: 12 }, (_, i) => i * 5), minute])].sort((a, b) => a - b);
  const set = (h: number, m: number) => onChange(`${two(h)}:${two(m)}`);
  const half = hour < 12 ? 0 : 12;
  return (
    <View style={{ gap: space.xs }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${formatTime(value) || "none"}`}
        accessibilityState={{ expanded: open }}
        onPress={() => { Keyboard.dismiss(); setOpen(!open); }}
        style={({ pressed }) => field.box(open, pressed)}
      >
        <FieldInside label={label} icon={Clock} on={open}>
          <Txt kind="value" color={value ? "foreground" : "mutedText"}>{formatTime(value) || "Not written down"}</Txt>
        </FieldInside>
      </Pressable>
      {open ? (
        <View ref={box} onLayout={() => around?.reveal(box.current)} style={{ gap: space.md, paddingTop: space.sm }}>
          <Chips options={[{ value: 0, label: "AM" }, { value: 12, label: "PM" }]} value={value ? half : null} onChange={(h) => set((hour % 12) + h, minute)} />
          <Labeled label="Hour">
            <Chips options={HOURS.map((h) => ({ value: h, label: String(h) }))} value={value ? hour % 12 || 12 : null} onChange={(h) => set((h % 12) + half, minute)} />
          </Labeled>
          <Labeled label="Minute">
            <Chips options={minutes.map((m) => ({ value: m, label: two(m) }))} value={value ? minute : null} onChange={(m) => set(hour, m)} />
          </Labeled>
        </View>
      ) : null}
    </View>
  );
}
