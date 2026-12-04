import { useQuery } from "@tanstack/react-query";
import { useTheme as useNextTheme } from "next-themes";
import { useEffect, useRef } from "react";

import { lovable } from "@/integrations/lovable-client";
import { profileQuery, saveThemePreference } from "@/lib/study-sets";
import { isTheme, themeFromAccount } from "@/lib/theme";

/** Once per signed-in user: apply the theme saved on the account, or save this device's choice. */
export function ThemeSync() {
  const { data: session } = lovable.auth.useSession();
  const userId = session?.user.id;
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
