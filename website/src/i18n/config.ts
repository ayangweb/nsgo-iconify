export const locales = ["zh-CN", "en-US"] as const;
export type AppLocale = (typeof locales)[number];
export const defaultLocale: AppLocale = "zh-CN";
export const localeCookie = "nsgo-iconify-locale";
export const localeMaxAge = 60 * 60 * 24 * 365;

export function isLocale(value: unknown): value is AppLocale {
  return value === "zh-CN" || value === "en-US";
}

export function resolveLocale(value: unknown): AppLocale {
  return isLocale(value) ? value : defaultLocale;
}
