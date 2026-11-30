import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { resolveThemePreference, themePreferenceScript, themeStorageKey } from "../src/lib/theme";

describe("theme bootstrap", () => {
  it.each(["light", "dark", "system", null, "", "invalid"])(
    "exposes the saved mode %s before any body content is rendered",
    (stored) => {
      const setAttribute = vi.fn();
      const storage = { getItem: vi.fn(() => stored), removeItem: vi.fn() };
      runInNewContext(themePreferenceScript, {
        localStorage: storage,
        document: { documentElement: { setAttribute } },
      });
      expect(storage.getItem).toHaveBeenCalledWith(themeStorageKey);
      expect(setAttribute).toHaveBeenCalledWith("data-theme-preference", resolveThemePreference(stored));
      // Invalid values must not reach next-themes and become invalid CSS classes.
      expect(storage.removeItem.mock.calls).toEqual(stored === "" || stored === "invalid" ? [[themeStorageKey]] : []);
    },
  );

  it("still initializes the UI when storage access is blocked", () => {
    const setAttribute = vi.fn();
    runInNewContext(themePreferenceScript, {
      get localStorage() { throw new Error("Storage blocked"); },
      document: { documentElement: { setAttribute } },
    });
    expect(setAttribute).toHaveBeenCalledWith("data-theme-preference", "system");
  });
});
