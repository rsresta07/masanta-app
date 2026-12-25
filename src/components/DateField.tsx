import DateTimePicker from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { isDate, localISO, monthLabel, monthOfDay, toDay } from "@/core/bs";
import { formatDay } from "@/lib/format";
import { space, useColors } from "@/theme";
import { Button, Field, Sheet, Txt } from "./ui";

/** Shows a date with its Nepali month, and opens the phone's own calendar. */
export function DateField({ label, value, onChange, optional }: { label: string; value: string; onChange: (iso: string) => void; optional?: boolean }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  if (Platform.OS === "web") return <Field label={`${label} (YYYY-MM-DD)`} value={value} onChangeText={onChange} />;
  const date = isDate(value) ? new Date(`${value}T12:00:00`) : new Date();
  const picker = (
    <DateTimePicker
      value={date}
      mode="date"
      display={Platform.OS === "ios" ? "inline" : "default"}
      accentColor={c.primary}
      onValueChange={(_, d) => {
        if (Platform.OS === "android") setOpen(false);
        onChange(localISO(d));
      }}
      onDismiss={() => setOpen(false)}
    />
  );
  return (
    <View style={{ gap: space.xs }}>
      <Txt kind="small" color="mutedText">{label}</Txt>
      <Pressable
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={{ minHeight: 46, borderWidth: 1, borderColor: c.input, borderRadius: 12, paddingHorizontal: 12, justifyContent: "center", backgroundColor: c.background }}
      >
        <Txt color={value ? "foreground" : "mutedText"}>{value ? `${formatDay(value)} · ${monthLabel(monthOfDay(toDay(value)))}` : "No date"}</Txt>
      </Pressable>
      {optional && value ? <Button small variant="ghost" title="Remove date" onPress={() => onChange("")} /> : null}
      {/* Android shows its own dialog; an iPhone draws the calendar in place, so it goes in a sheet. */}
      {Platform.OS === "android" && open ? picker : null}
      {Platform.OS === "ios" ? (
        <Sheet open={open} onClose={() => setOpen(false)} title={label}>
          {picker}
          <Button title="Done" onPress={() => setOpen(false)} />
        </Sheet>
      ) : null}
    </View>
  );
}
