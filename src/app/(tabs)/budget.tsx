/** The current month. */
import { useRouter } from "expo-router";
import { History } from "lucide-react-native";
import { Button, Screen } from "@/components/ui";
import { pickCurrentMonth } from "@/core/types";
import { MonthDetails } from "@/features/MonthCard";
import { useWorkspace } from "@/store";

export default function Budget() {
  const router = useRouter();
  const month = pickCurrentMonth(useWorkspace().months);
  return (
    <Screen>
      {month ? <MonthDetails month={month} /> : null}
      <Button title="Past months" icon={History} variant="secondary" onPress={() => router.push("/months")} />
    </Screen>
  );
}
