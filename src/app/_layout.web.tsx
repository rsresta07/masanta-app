/**
 * Used only by the browser preview. In a browser SQLite loads in the background, so the app has to wait for
 * it; on a phone it is there at once and `_layout.tsx` runs directly.
 */
import { openDatabaseAsync } from "expo-sqlite";
import { useEffect, useState, type ComponentType } from "react";

export default function WebRootLayout() {
  const [Layout, setLayout] = useState<ComponentType | null>(null);
  useEffect(() => {
    void openDatabaseAsync(":memory:").then(async () => {
      const app = await import("./_layout.tsx");
      setLayout(() => app.default);
    });
  }, []);
  return Layout ? <Layout /> : null;
}
