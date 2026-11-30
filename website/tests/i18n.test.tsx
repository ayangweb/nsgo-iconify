import { renderToStaticMarkup } from "react-dom/server";
import { runInNewContext } from "node:vm";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import zh from "../messages/zh-CN.json";
import en from "../messages/en-US.json";
import { defaultLocale, isLocale, localeCookie, localeMaxAge, resolveLocale } from "../src/i18n/config";
import { legacyLocaleScript } from "../src/i18n/legacy-locale";
import ErrorPage from "../src/app/error";

const cookieStore = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => cookieStore }));
vi.mock("next-intl/server", () => ({ getRequestConfig: (callback: unknown) => callback }));

beforeEach(() => vi.clearAllMocks());

describe("translation catalogs", () => {
  it("keeps both languages complete and formats every message without fallbacks", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(zh).sort());
    for (const namespace of Object.keys(zh) as (keyof typeof zh)[]) {
      expect(Object.keys(en[namespace]).sort()).toEqual(Object.keys(zh[namespace]).sort());
    }
    for (const locale of ["zh-CN", "en-US"] as const) {
      const messages = locale === "zh-CN" ? zh : en;
      for (const entries of Object.values(messages)) {
        for (const value of Object.values(entries)) {
          const t = createTranslator({
            locale,
            messages: { value },
            onError: (error) => { throw error; },
          });
          for (const count of [0, 1, 2, 1234]) {
            const result = t("value", {
              count, progress: 50, format: "SVG", id: "lucide:search",
              name: "Lucide", color: "#167c55", label: "Language",
              language: "English", theme: "Dark",
            });
            expect(result.trim()).not.toBe("");
          }
        }
      }
    }
  });

  it.each(["zh-CN", "en-US"] as const)("renders the error boundary in %s", (locale) => {
    const markup = renderToStaticMarkup(
      <NextIntlClientProvider locale={locale} messages={locale === "zh-CN" ? zh : en} timeZone="UTC">
        <ErrorPage reset={() => {}} />
      </NextIntlClientProvider>,
    );
    expect(markup).toContain(locale === "zh-CN" ? zh.Error.title : en.Error.title);
    expect(markup).toContain(locale === "zh-CN" ? zh.Error.retry : en.Error.retry);
    if (locale === "en-US") expect(markup).not.toMatch(/\p{Script=Han}/u);
  });
});

describe("request locale and persistence", () => {
  it("accepts only supported locales and keeps a deterministic first visit", () => {
    for (const value of [null, undefined, "", "fr", "EN", "__proto__", {}, 1]) {
      expect(isLocale(value)).toBe(false);
      expect(resolveLocale(value)).toBe(defaultLocale);
    }
    expect(resolveLocale("en-US")).toBe("en-US");
    expect(resolveLocale("zh-CN")).toBe("zh-CN");
  });

  it.each([undefined, "broken", "zh-CN", "en-US"])("resolves %s before loading messages", async (value) => {
    cookieStore.get.mockReturnValue(value === undefined ? undefined : { value });
    const { default: requestConfig } = await import("../src/i18n/request");
    const config = await requestConfig({ requestLocale: Promise.resolve(undefined) });
    const locale = resolveLocale(value);
    expect(cookieStore.get).toHaveBeenCalledWith(localeCookie);
    expect(config.locale).toBe(locale);
    expect(config.messages).toEqual(locale === "zh-CN" ? zh : en);
  });

  it("writes a persistent site-wide cookie and rejects invalid action input", async () => {
    const { setLocale } = await import("../src/i18n/actions");
    await setLocale("en-US");
    await setLocale("zh-CN");
    expect(cookieStore.set).toHaveBeenNthCalledWith(1, localeCookie, "en-US", {
      path: "/", maxAge: localeMaxAge, sameSite: "lax",
    });
    expect(cookieStore.set).toHaveBeenNthCalledWith(2, localeCookie, "zh-CN", {
      path: "/", maxAge: localeMaxAge, sameSite: "lax",
    });
    await expect(setLocale("fr")).rejects.toThrow("Unsupported locale");
    expect(cookieStore.set).toHaveBeenCalledTimes(2);
  });
});

describe("one-time migration of browser-only legacy preferences", () => {
  function migrate(legacy: string | null, cookie = "", blocked = false) {
    const reload = vi.fn();
    const removeItem = vi.fn();
    const style: { visibility?: string } = {};
    const document = {
      documentElement: { style },
      get cookie() { return cookie; },
      set cookie(value: string) { if (!blocked) cookie = value.split(";")[0]; },
    };
    const context = {
      document,
      localStorage: { getItem: () => legacy, removeItem },
      location: { reload },
    };
    runInNewContext(legacyLocaleScript, context);
    // A second document with the saved cookie must never enter a reload loop.
    runInNewContext(legacyLocaleScript, context);
    return { reload, removeItem, style, cookie };
  }

  it("migrates English once before paint and preserves Chinese without reloading", () => {
    const english = migrate("en");
    expect(english.reload).toHaveBeenCalledTimes(1);
    expect(english.style.visibility).toBe("hidden");
    expect(english.cookie).toBe(`${localeCookie}=en-US`);
    const chinese = migrate("zh");
    expect(chinese.cookie).toBe(`${localeCookie}=zh-CN`);
    expect(chinese.reload).not.toHaveBeenCalled();
  });

  it("treats a valid cookie as authoritative and tolerates blocked storage", () => {
    expect(migrate("en", `${localeCookie}=zh-CN`).cookie).toBe(`${localeCookie}=zh-CN`);
    for (const result of [migrate(null), migrate("fr"), migrate("en", "", true)]) {
      expect(result.reload).not.toHaveBeenCalled();
      expect(result.style.visibility).toBeUndefined();
    }
    expect(() => runInNewContext(legacyLocaleScript, {
      document: { cookie: "" },
      localStorage: { getItem: () => { throw new Error("Storage blocked"); } },
    })).not.toThrow();
  });
});
