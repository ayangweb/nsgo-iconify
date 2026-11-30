export const themeStorageKey = "nsgo-iconify:theme";

export function resolveThemePreference(value: unknown) {
  return value === "light" || value === "dark" ? value : "system";
}

// next-themes applies the resolved light/dark class before rendering the body.
// Keep the *chosen* mode separately: a resolved class cannot distinguish an
// explicit choice from "system". CSS can then show the right icon before React.
export const themePreferenceScript = `(() => {
  let theme = 'system';
  try {
    const stored = localStorage.getItem('${themeStorageKey}');
    if (stored === 'light' || stored === 'dark' || stored === 'system') theme = stored;
    else if (stored !== null) localStorage.removeItem('${themeStorageKey}');
  } catch {}
  document.documentElement.setAttribute('data-theme-preference', theme);
})();`;
