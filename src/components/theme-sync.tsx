import { useQuery } from "@tanstack/react-query";
import { useTheme as useNextTheme } from "next-themes";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { profileQuery, saveThemePreference } from "@/lib/study-sets";
import { isTheme, themeFromAccount } from "@/lib/theme";

interface ThemeSyncProps {
  session?: import("@supabase/supabase-js").RealtimeChannel;
}

/** Once per signed-in user: apply the theme saved on the account, or save this device's choice. */
export function ThemeSync({ session }: ThemeSyncProps = {}) {
  // Use session from prop (passed from RootComponent via route context) or fall back to client-side only
  const [userId, setUserId] = useState<string | undefined>(undefined);

  // Initialize from prop on mount if available
  useEffect(() => {
    if (session?.user?.id) {
      setUserId(session.user.id);
    }
  }, [session]);

  const { theme, setTheme } = useNextTheme();
  const { data: profile, isSuccess } = useQuery({
    ...profileQuery(userId ?? ""),
    enabled: Boolean(userId),
  });
  const syncedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!userId || !isSuccess || syncedFor.current === userId) return;
    syncedFor.current = userId;
    const saved = profile?.theme;
    const next = themeFromAccount(saved, theme);
    if (next) setTheme(next);
    else if (!isTheme(saved) && isTheme(theme)) {
      void saveThemePreference(userId, theme).catch(() => undefined);
    }
  }, [userId, isSuccess, profile, theme, setTheme]);

  return null;
}