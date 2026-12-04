import { useTheme as useNextTheme } from "next-themes";
import { useCallback, useEffect, useState } from "react";

import { lovable } from "@/integrations/lovable-client";
import { saveThemePreference } from "@/lib/study-sets";
import { DEFAULT_THEME, isTheme, type Theme } from "@/lib/theme";

export type { Theme };

/** App-wide theme: next-themes for the device, plus profiles.theme for signed-in users. */
export function useTheme() {
  const { theme: stored, setTheme: setDeviceTheme } = useNextTheme();
  const { data: session } = lovable.auth.useSession();
  const userId = session?.user.id;
  // The stored choice is only known in the browser; render the default until mounted.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const setTheme = useCallback(
    (next: Theme) => {
      const root = document.documentElement;
      root.classList.add("theme-transition");
      window.setTimeout(() => root.classList.remove("theme-transition"), 250);
      setDeviceTheme(next);
      if (userId) void saveThemePreference(userId, next).catch(() => undefined);
    },
    [setDeviceTheme, userId],
  );

  const theme: Theme = mounted && isTheme(stored) ? stored : DEFAULT_THEME;
  return { theme, setTheme };
}
