"use client";

import { useTheme as useNextTheme } from "next-themes";
import { useCallback, useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { saveThemePreference } from "@/lib/study-sets";
import { DEFAULT_THEME, isTheme, type Theme } from "@/lib/theme";

export type { Theme };

/** App-wide theme: next-themes for the device, plus profiles.theme for signed-in users. */
export function useTheme() {
  const { theme: stored, setTheme: setDeviceTheme } = useNextTheme();
  const [userId, setUserId] = useState<string | undefined>(undefined);

  // Initialize session from Supabase on mount (client-side only)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data?.session?.user?.id) {
        setUserId(data.session.user.id);
      }
    });
  }, []);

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

  const theme: Theme = stored && isTheme(stored) ? stored : DEFAULT_THEME;
  return { theme, setTheme };
}
