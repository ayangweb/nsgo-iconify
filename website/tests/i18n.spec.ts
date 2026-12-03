import { expect, test, type Page } from "@playwright/test";
import { localeCookie } from "../src/i18n/config";

async function switchLanguage(page: Page, from: "zh-CN" | "en-US", to: "zh-CN" | "en-US") {
  await page.getByRole("button", { name: from === "zh-CN" ? "界面语言" : "Language", exact: true }).click();
  await page.getByRole("menuitemradio", { name: to === "zh-CN" ? "简体中文" : "English", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", to === "zh-CN" ? "zh-CN" : "en-US");
  await expect(page.getByRole("button", { name: to === "zh-CN" ? "界面语言" : "Language", exact: true })).toBeEnabled();
}

test("first visit, saved locales and invalid cookies render correctly without JavaScript", async ({ browser, baseURL }) => {
  for (const saved of [undefined, "en-US", "zh-CN", "invalid"]) {
    const context = await browser.newContext({ javaScriptEnabled: false });
    try {
      if (saved) await context.addCookies([{ name: localeCookie, value: saved, url: baseURL! }]);
      const page = await context.newPage();
      const response = await page.goto(baseURL!);
      expect(response?.status()).toBe(200);
      const english = saved === "en-US";
      await expect(page.locator("html")).toHaveAttribute("lang", english ? "en-US" : "zh-CN");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(english ? "All icons" : "全部图标");
      await expect(page.getByRole("searchbox")).toHaveAttribute("placeholder", english ? "Search icons or collections…" : "搜索图标或图标集，支持中文、英文…");
      await expect(page.getByRole("link", { name: english ? "GitHub repository" : "GitHub 仓库", exact: true })).toBeVisible();
      await expect(page).toHaveTitle(english ? "NSGo Iconify — Find icons for your next idea" : "NSGo Iconify — 为下一个灵感，找到图标");
      await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute("content", english ? "en_US" : "zh_CN");
      await page.reload();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(english ? "All icons" : "全部图标");
    } finally {
      await context.close();
    }
  }
});

test("English survives reload and reopening with no Chinese render during hydration", async ({ page, context, browser, baseURL }) => {
  await page.goto("/");
  await switchLanguage(page, "zh-CN", "en-US");
  const cookie = (await context.cookies()).find((item) => item.name === localeCookie);
  expect(cookie).toMatchObject({ value: "en-US", path: "/", sameSite: "Lax" });
  expect(cookie!.expires).toBeGreaterThan(Date.now() / 1000 + 300 * 24 * 60 * 60);
  await page.addInitScript(() => {
    const seen: string[] = [];
    Object.assign(window, { __languageRenders: seen });
    new MutationObserver(() => {
      const label = document.querySelector('.primary-search input')?.getAttribute("aria-label");
      if (label && seen.at(-1) !== label) seen.push(label);
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-label"] });
  });
  await page.reload();
  await expect(page.getByRole("searchbox", { name: "Search icons and collections", exact: true })).toBeVisible();
  await expect(page.locator(".icon-card").first()).toBeVisible();
  expect(await page.evaluate(() => Reflect.get(window, "__languageRenders"))).toEqual(["Search icons and collections"]);

  const reopened = await browser.newContext({ storageState: await context.storageState(), javaScriptEnabled: false });
  try {
    await page.close();
    const nextPage = await reopened.newPage();
    await nextPage.goto(baseURL!);
    await expect(nextPage.getByRole("heading", { level: 1 })).toHaveText("All icons");
    await expect(nextPage.locator("html")).toHaveAttribute("lang", "en-US");
  } finally {
    await reopened.close();
  }
});

test("switching preserves filters, format, favorites, scroll, DOM and the search worker", async ({ page }, testInfo) => {
  const workers: string[] = [];
  const navigations: string[] = [];
  let saves = 0;
  page.on("worker", (worker) => workers.push(worker.url()));
  page.on("request", (request) => {
    if (request.headers()["next-action"]) saves++;
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) navigations.push(request.url());
  });
  await page.goto("/?set=lucide");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lucide");
  await expect(page.locator(".icon-card").first()).toBeVisible();
  const grid = page.locator("#icon-results");
  await page.locator(".format-switch").getByRole("radio", { name: "SVG", exact: true }).click();
  await page.locator(".icon-card").first().getByRole("button", { name: /^收藏 / }).click();
  await grid.evaluate((element) => { element.scrollTop = 1200; element.setAttribute("data-preserved", "true"); });
  await expect.poll(() => grid.evaluate((element) => element.scrollTop)).toBeGreaterThan(1000);
  const top = await grid.evaluate((element) => element.scrollTop);
  const firstIcon = await page.locator(".icon-card").first().getByRole("button", { name: /^查看 / }).getAttribute("aria-label");
  const url = page.url();
  await switchLanguage(page, "zh-CN", "en-US");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lucide");
  await expect(grid).toHaveAttribute("data-preserved", "true");
  expect(await grid.evaluate((element) => element.scrollTop)).toBe(top);
  await expect(page.locator(".format-switch").getByRole("radio", { name: "SVG", exact: true })).toHaveAttribute("aria-checked", "true");
  await expect(page.locator(".workspace-nav").getByRole("button", { name: /Favorites/ })).toContainText("1");
  expect(await page.locator(".icon-card").first().getByRole("button", { name: /^View / }).getAttribute("aria-label")).toBe(firstIcon!.replace("查看 ", "View "));
  expect(page.url()).toBe(url);
  expect(workers).toHaveLength(1);
  expect(navigations).toHaveLength(1);
  expect(saves).toBe(1);
  await switchLanguage(page, "en-US", "en-US");
  expect(saves).toBe(1);
  await expect(page.locator(".icon-card .icon-preview > svg").first()).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("english-desktop.png"), fullPage: true });

  const search = page.getByRole("searchbox");
  await search.fill("lucide:search");
  await expect(page.getByRole("button", { name: "View lucide:search", exact: true })).toBeVisible();
  await switchLanguage(page, "en-US", "zh-CN");
  await expect(search).toHaveValue("lucide:search");
  await expect(page.getByRole("button", { name: "查看 lucide:search", exact: true })).toBeVisible();
  expect(workers).toHaveLength(1);
  expect(navigations).toHaveLength(1);
});

test("English details, mobile navigation, empty states and clipboard failures are translated", async ({ page, context, baseURL }, testInfo) => {
  await context.addCookies([{ name: localeCookie, value: "en-US", url: baseURL! }]);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
      writeText: async () => { throw new Error("Clipboard denied"); },
    } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?set=lucide&q=lucide:search");
  await page.getByRole("button", { name: "Open collection filters", exact: true }).click();
  const drawer = page.getByRole("dialog", { name: "Filter collections", exact: true });
  await expect(drawer.getByRole("button", { name: "All icons", exact: true })).toBeVisible();
  await drawer.getByRole("button", { name: "Close menu", exact: true }).click();
  await page.getByRole("button", { name: "View lucide:search", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("slider", { name: "Preview size", exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Download SVG", exact: true })).toBeVisible();
  await expect(dialog).toContainText("by Lucide Contributors");
  await expect(dialog.getByRole("link", { name: "License", exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("english-mobile-detail.png"), fullPage: true });
  await dialog.getByRole("button", { name: "Copy full code", exact: true }).click();
  await expect(page.getByText("Clipboard unavailable. Select and copy the code manually.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Close notification", exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Close details", exact: true }).click();
  await page.getByRole("searchbox").fill("zxqv9876-no-such-icon");
  await expect(page.getByText("No icons found", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("legacy English migrates once without painting Chinese and a cookie wins over stale storage", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: {
    cookies: [],
    origins: [{ origin: baseURL!, localStorage: [{ name: "nsgo-iconify:locale", value: "en" }] }],
  } });
  try {
    const page = await context.newPage();
    let documents = 0;
    page.on("request", (request) => { if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documents++; });
    await page.addInitScript(() => {
      new MutationObserver(() => {
        const header = document.querySelector('.primary-search input[aria-label="搜索图标和图标集"]');
        if (header && getComputedStyle(header).visibility !== "hidden") localStorage.setItem("wrong-language-painted", "true");
      }).observe(document, { subtree: true, childList: true });
    });
    await page.goto(baseURL!).catch((error: Error) => {
      if (!error.message.includes("ERR_ABORTED")) throw error;
    });
    await expect(page.getByRole("searchbox", { name: "Search icons and collections", exact: true })).toBeVisible();
    expect(documents).toBe(2);
    expect(await page.evaluate(() => localStorage.getItem("nsgo-iconify:locale"))).toBeNull();
    expect(await page.evaluate(() => localStorage.getItem("wrong-language-painted"))).toBeNull();
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "en-US");
    expect(documents).toBe(3);
    await page.evaluate(() => localStorage.setItem("nsgo-iconify:locale", "zh"));
    await page.reload();
    await expect(page.getByRole("searchbox", { name: "Search icons and collections", exact: true })).toBeVisible();
    expect(documents).toBe(4);
  } finally {
    await context.close();
  }
});

test("blocked localStorage does not affect language persistence and reports translated favorites errors", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: localeCookie, value: "en-US", url: baseURL! }]);
  await page.addInitScript(() => {
    Storage.prototype.getItem = () => { throw new Error("Storage denied"); };
    Storage.prototype.setItem = () => { throw new Error("Storage denied"); };
  });
  await page.goto("/");
  await expect(page.getByText("Could not read favorites. You can still save icons for this session.", { exact: true })).toBeVisible();
  await switchLanguage(page, "en-US", "zh-CN");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("全部图标");
});

test("a failed locale save keeps the current language and offers a translated retry message", async ({ page }) => {
  await page.goto("/");
  await page.route("**/*", (route) => route.request().headers()["next-action"] ? route.abort() : route.continue());
  await page.getByRole("button", { name: "界面语言", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "English", exact: true }).click();
  await expect(page.getByText("语言设置未能保存，请重试。", { exact: true })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  await expect(page.getByRole("button", { name: "界面语言", exact: true })).toBeEnabled();
});

test("index failure counts translate immediately and retry restores search", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: localeCookie, value: "en-US", url: baseURL! }]);
  let failIndex = true;
  await page.route("**/data/json/lucide-index.*.json.br", (route) => failIndex
    ? route.fulfill({ status: 503, contentType: "application/json", body: "{}" })
    : route.continue());
  await page.goto("/?q=lucide:search");
  await expect(page.locator(".inline-notice[role=alert]")).toContainText("1 collection index failed to load. Please retry.");
  await switchLanguage(page, "en-US", "zh-CN");
  await expect(page.locator(".inline-notice[role=alert]")).toContainText("1 个图标集索引加载失败，请重试。");
  failIndex = false;
  await page.getByRole("button", { name: "重试加载", exact: true }).click();
  await expect(page.getByRole("button", { name: "查看 lucide:search", exact: true })).toBeVisible();
  await expect(page.locator(".inline-notice[role=alert]")).toHaveCount(0);
});

test("404 pages use the saved request language", async ({ browser, baseURL }) => {
  for (const locale of ["zh-CN", "en-US"]) {
    const context = await browser.newContext({ javaScriptEnabled: false });
    try {
      await context.addCookies([{ name: localeCookie, value: locale, url: baseURL! }]);
      const page = await context.newPage();
      const response = await page.goto(`${baseURL}/missing-icon-page`);
      expect(response?.status()).toBe(404);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(locale === "en-US" ? "There are no icons on this page" : "这个页面暂时没有图标");
      await expect(page.getByRole("link", { name: locale === "en-US" ? "Explore all icons" : "探索全部图标", exact: true })).toBeVisible();
    } finally {
      await context.close();
    }
  }
});
