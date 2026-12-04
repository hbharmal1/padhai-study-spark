export const THEME_STORAGE_KEY = "padhai-theme";

export const THEME_OPTIONS = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
] as const;

export type Theme = (typeof THEME_OPTIONS)[number]["value"];

/** First visit follows the device setting. */
export const DEFAULT_THEME: Theme = "system";

export function isTheme(value: unknown): value is Theme {
  return THEME_OPTIONS.some((option) => option.value === value);
}

/**
 * The theme saved on the account wins over this device's choice, so it follows the
 * person across devices. Returns null when there is nothing to change.
 */
export function themeFromAccount(saved: unknown, current: unknown): Theme | null {
  if (!isTheme(saved) || saved === current) return null;
  return saved;
}
