import { Eye, EyeOff } from "./icons";
import { IconButton } from "./ui";
import { setHidden, useSetting } from "@/store";

/** Hides every amount in the app, for when someone looks over your shoulder. */
export function EyeButton() {
  const hidden = useSetting("hide-amounts") === "1";
  return <IconButton icon={hidden ? EyeOff : Eye} label={hidden ? "Show amounts" : "Hide amounts"} onPress={() => setHidden(!hidden)} />;
}
