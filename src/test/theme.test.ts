import { describe, expect, it } from "vitest";

import { DEFAULT_THEME, THEME_OPTIONS, isTheme, themeFromAccount } from "@/lib/theme";

describe("theme choices", () => {
  it("offers Light, Dark and System", () => {
    expect(THEME_OPTIONS.map((option) => option.label)).toEqual(["Light", "Dark", "System"]);
  });

  it("defaults to System on the first visit", () => {
    expect(DEFAULT_THEME).toBe("system");
  });

  it("rejects unknown values", () => {
    expect(isTheme("dark")).toBe(true);
    expect(isTheme("sepia")).toBe(false);
    expect(isTheme(null)).toBe(false);
  });
});

describe("theme saved on the account", () => {
  it("replaces a different choice on this device", () => {
    expect(themeFromAccount("dark", "light")).toBe("dark");
    expect(themeFromAccount("system", "dark")).toBe("system");
  });

  it("changes nothing when it matches or was never saved", () => {
    expect(themeFromAccount("dark", "dark")).toBeNull();
    expect(themeFromAccount(null, "light")).toBeNull();
    expect(themeFromAccount("sepia", "light")).toBeNull();
  });
});
