/** Opens the page a tapped notification is about. Drawn once, in `app/_layout.tsx`; it shows nothing itself. */
import { useRouter, type Href } from "expo-router";
import { clearLastNotificationResponse } from "expo-notifications/build/NotificationsEmitter";
import { useLastNotificationResponse } from "expo-notifications/build/useLastNotificationResponse";
import { useEffect } from "react";

export function NoticeTaps() {
  const router = useRouter();
  const tapped = useLastNotificationResponse();
  useEffect(() => {
    const href = tapped?.notification.request.content.data?.href;
    if (typeof href !== "string") return;
    clearLastNotificationResponse(); // or the next start would open it again
    router.navigate(href as Href);
  }, [tapped, router]);
  return null;
}
