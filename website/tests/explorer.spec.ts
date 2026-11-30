import { expect, test, type Page } from "@playwright/test";

const FAVORITES_KEY = "nsgo-iconify:favorites:v1";
const searchIcon = (page: Page) =>
  page.getByRole("button", { name: "查看 lucide:search", exact: true });
const cards = (page: Page) => page.locator(".icon-card");

async function openSearch(page: Page) {
  await page.goto("/?set=lucide&q=search");
  await expect(searchIcon(page)).toBeVisible();
  await expect(searchIcon(page).locator("svg")).toBeVisible();
}

async function waitForCompleteIndex(page: Page) {
  await expect(page.locator(".index-status")).not.toContainText("索引加载中", {
    timeout: 90_000,
  });
  await expect(page.locator('[aria-label="搜索中"]')).toHaveCount(0);
}

async function enterQuery(page: Page, value: string) {
  await page
    .getByRole("searchbox", { name: "搜索图标", exact: true })
    .fill(value);
  // URL synchronization follows the input debounce; then wait for the worker reply.
  await expect
    .poll(() => new URL(page.url()).searchParams.get("q"))
    .toBe(value || null);
  await expect(page.locator('[aria-label="搜索中"]')).toHaveCount(0);
}

test("real collection data renders in a bounded virtual grid", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await expect(page).toHaveTitle(/NSGo Iconify/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("全部图标");
  await expect(cards(page).first()).toBeVisible();
  await expect(
    cards(page).first().locator(".icon-preview > svg"),
  ).toBeVisible();
  await waitForCompleteIndex(page);

  const manifest = await (await page.request.get("/data/manifest.json")).json();
  expect(manifest.collections.length).toBeGreaterThan(250);
  expect(manifest.totalIcons).toBeGreaterThan(500_000);
  await expect(page.getByTestId("result-count")).toHaveText(
    manifest.totalIcons.toLocaleString("en-US"),
  );
  expect(await cards(page).count()).toBeLessThan(160);

  const grid = page.locator("#icon-results");
  const gridBounds = await grid.boundingBox();
  expect(gridBounds).not.toBeNull();
  expect(gridBounds!.y).toBeLessThan(160);
  await expect
    .poll(() =>
      grid.evaluate((element) => {
        const viewport = element.getBoundingClientRect();
        return [...element.querySelectorAll(".icon-card")].filter((card) => {
          const bounds = card.getBoundingClientRect();
          return (
            bounds.top >= viewport.top &&
            bounds.bottom <= Math.min(viewport.bottom, window.innerHeight) &&
            bounds.left >= viewport.left &&
            bounds.right <= viewport.right
          );
        }).length;
      }),
    )
    .toBeGreaterThan(45);

  const firstName = await cards(page)
    .first()
    .getByRole("button", { name: /^查看 / })
    .getAttribute("aria-label");
  await page.locator("#icon-results").evaluate((element) => {
    element.scrollTop = 4500;
  });
  await expect
    .poll(async () =>
      cards(page)
        .first()
        .getByRole("button", { name: /^查看 / })
        .getAttribute("aria-label"),
    )
    .not.toBe(firstName);
  expect(await cards(page).count()).toBeLessThan(160);
  expect(errors).toEqual([]);
});

test("English, Chinese, typos, collection names and category filters compose", async ({
  page,
}) => {
  await openSearch(page);
  const search = page.getByRole("searchbox", { name: "搜索图标", exact: true });

  await enterQuery(page, "Search");
  await expect(searchIcon(page)).toBeVisible();
  await expect(searchIcon(page).locator("mark").first()).toHaveText("search");
  await enterQuery(page, "搜索");
  await expect(searchIcon(page)).toBeVisible();
  await expect(searchIcon(page).locator("mark").first()).toContainText("搜索");
  await enterQuery(page, "serach");
  await expect(searchIcon(page)).toBeVisible();
  await enterQuery(page, "lucide 搜索");
  await expect(searchIcon(page)).toBeVisible();
  expect(
    await page
      .locator('.icon-card [aria-label^="查看 "]')
      .evaluateAll((buttons) =>
        buttons.every((button) =>
          button.getAttribute("aria-label")?.startsWith("查看 lucide:"),
        ),
      ),
  ).toBe(true);

  await page
    .getByRole("textbox", { name: "搜索图标集", exact: true })
    .fill("Lucide");
  await expect(page.getByTitle(/^Lucide ·/)).toBeVisible();
  expect(
    await page.locator(".collection-list .collection-item").count(),
  ).toBeGreaterThan(0);
  await page.getByRole("button", { name: "清空图标集搜索" }).click();

  await page.getByRole("combobox", { name: "图标分类" }).selectOption("Logos");
  await enterQuery(page, "github");
  await expect(cards(page).first()).toBeVisible();
  await waitForCompleteIndex(page);
  const manifest = await (await page.request.get("/data/manifest.json")).json();
  const logoPrefixes = manifest.collections
    .filter(
      (collection: { category: string }) => collection.category === "Logos",
    )
    .map((collection: { prefix: string }) => collection.prefix);
  const prefixes = await page
    .locator('.icon-card [aria-label^="查看 "]')
    .evaluateAll((buttons) =>
      buttons.map(
        (button) => button.getAttribute("aria-label")?.slice(3).split(":")[0],
      ),
    );
  expect(prefixes.length).toBeGreaterThan(0);
  expect(prefixes.every((prefix) => logoPrefixes.includes(prefix))).toBe(true);

  await enterQuery(page, "zxqv9876-no-such-icon");
  await expect(
    page.getByText("还没有找到合适的图标", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "清空搜索", exact: true }).click();
  await expect(search).toHaveValue("");
  await expect(cards(page).first()).toBeVisible();
});

test("favorites survive search, view changes and reload, and support quick removal", async ({
  page,
}) => {
  await openSearch(page);
  await page
    .getByRole("button", { name: "收藏 lucide:search", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "取消收藏 lucide:search", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await enterQuery(page, "heart");
  await expect(
    page.getByRole("button", { name: "查看 lucide:heart", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "收藏 lucide:heart", exact: true })
    .click();
  await page
    .locator(".workspace-nav")
    .getByRole("button", { name: /我的收藏/ })
    .click();
  await expect(
    page.getByRole("heading", { name: "我的收藏", exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId("result-count")).toHaveText("1");
  await enterQuery(page, "search");
  await expect(searchIcon(page)).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key) ?? "[]"),
        FAVORITES_KEY,
      ),
    )
    .toEqual(["lucide:search", "lucide:heart"]);
  await expect(page).toHaveURL(/view=favorites/);

  await page.reload();
  await expect(
    page.getByRole("heading", { name: "我的收藏", exact: true }),
  ).toBeVisible();
  await expect(searchIcon(page)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "取消收藏 lucide:search", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("button", { name: "取消收藏 lucide:search", exact: true })
    .click();
  await expect(
    page.getByText("还没有找到合适的图标", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "清空搜索", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "查看 lucide:heart", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "取消收藏 lucide:heart", exact: true })
    .click();
  await expect(page.getByText("还没有收藏图标", { exact: true })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate((key) => localStorage.getItem(key), FAVORITES_KEY),
    )
    .toBe("[]");
});

test("details show and copy runnable Go, NSGo TSX and original SVG", async ({
  page,
}) => {
  await openSearch(page);
  await searchIcon(page).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("heading", { name: "search", exact: true }),
  ).toBeVisible();
  await expect(dialog.locator("pre")).toContainText("iconpack.Search()");
  await expect(dialog.locator("pre")).toContainText(
    "github.com/ayangweb/nsgo-iconify/icons/lucide",
  );
  await dialog.getByRole("button", { name: "复制完整代码" }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain("core.Icon{");

  await dialog.getByRole("tab", { name: "TSX", exact: true }).click();
  await expect(dialog.locator("pre")).toContainText(
    'import { Image } from "nsgo"',
  );
  await expect(dialog.locator("pre")).toContainText(
    "./assets/icons/lucide/search.svg",
  );
  await expect(dialog).toContainText(
    "go run ./cmd/iconiforge generate -set lucide -icons search -svg-assets",
  );
  await dialog.getByRole("button", { name: "复制完整代码" }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain("<Image");

  await dialog.getByRole("tab", { name: "SVG", exact: true }).click();
  await expect(dialog.locator("pre")).toContainText("<svg");
  await dialog.getByRole("button", { name: "复制完整代码" }).click();
  const copiedSvg = await page.evaluate(() => navigator.clipboard.readText());
  expect(copiedSvg).toContain("<svg");
  expect(copiedSvg).toContain('viewBox="0 0 24 24"');
  const downloadPromise = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "SVG", exact: true }).click();
  expect((await downloadPromise).suggestedFilename()).toBe("lucide-search.svg");

  await dialog.getByRole("slider", { name: "预览尺寸" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(dialog).toContainText("68px");
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(searchIcon(page)).toBeFocused();
});

test("grid quick copy uses the selected format without opening details", async ({
  page,
}) => {
  await openSearch(page);
  await page
    .locator(".format-switch")
    .getByRole("button", { name: "SVG", exact: true })
    .click();
  const searchCard = cards(page).filter({ has: searchIcon(page) });
  await searchCard.hover();
  await searchCard
    .getByRole("button", { name: "复制 SVG 代码 lucide:search", exact: true })
    .click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain('viewBox="0 0 24 24"');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("<svg");
  await expect(
    searchCard.getByRole("button", {
      name: "已复制 lucide:search",
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).not.toBeVisible();
});

test("failed quick copy reports the error without claiming success", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async () => {
          throw new DOMException("Clipboard write denied", "NotAllowedError");
        },
      },
    });
  });
  await openSearch(page);
  const searchCard = cards(page).filter({ has: searchIcon(page) });
  await searchCard.hover();
  const copy = searchCard.getByRole("button", {
    name: "复制 Go 代码 lucide:search",
    exact: true,
  });
  await copy.click();
  await expect(
    page.getByText("复制失败，请打开详情后选中代码手动复制。", { exact: true }),
  ).toBeVisible();
  await expect(copy).toBeEnabled();
  await expect(
    searchCard.getByRole("button", {
      name: "已复制 lucide:search",
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(page.getByRole("dialog")).not.toBeVisible();
});

test("single collection browsing omits repeated collection labels", async ({
  page,
}) => {
  await openSearch(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lucide");
  const searchCard = cards(page).filter({ has: searchIcon(page) });
  await expect(searchCard.getByText("lucide", { exact: true })).toHaveCount(0);

  await page
    .locator(".workspace-nav")
    .getByRole("button", { name: /^全部图标/ })
    .click();
  await expect
    .poll(() => new URL(page.url()).searchParams.get("set"))
    .toBeNull();
  await expect(searchCard.getByText("lucide", { exact: true })).toBeVisible();
});

test("language switching updates the workspace and survives reload", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("全部图标");
  await page.getByRole("button", { name: "切换为英文", exact: true }).click();
  const englishSearch = page.getByRole("searchbox", {
    name: "Search icons",
    exact: true,
  });
  await expect(englishSearch).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("All icons");
  await englishSearch.fill("lucide:search");
  await expect(
    page.getByRole("button", { name: "View lucide:search", exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => new URL(page.url()).searchParams.get("q"))
    .toBe("lucide:search");

  await page.reload();
  await expect(englishSearch).toHaveValue("lucide:search");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("All icons");
  await page
    .getByRole("button", { name: "View lucide:search", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "search", exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("slider", { name: "Preview size", exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Copy full code", exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("link", { name: "License", exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("link", { name: "Attribution", exact: true }),
  ).toBeVisible();
  await expect(dialog.locator("pre")).toContainText("iconpack.Search()");
  await dialog
    .getByRole("button", { name: "Close details", exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  await page
    .getByRole("button", { name: "Switch to Chinese", exact: true })
    .click();
  await expect(
    page.getByRole("searchbox", { name: "搜索图标", exact: true }),
  ).toHaveValue("lucide:search");
  await expect(searchIcon(page)).toBeVisible();
  await searchIcon(page).click();
  await expect(
    dialog.getByRole("slider", { name: "预览尺寸", exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "复制完整代码", exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("link", { name: "许可证", exact: true }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "关闭详情", exact: true }).click();
});

test("keyboard search and a persistent dark theme work", async ({ page }) => {
  await page.goto("/");
  await expect(cards(page).first()).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(
    page.getByRole("searchbox", { name: "搜索图标", exact: true }),
  ).toBeFocused();
  await page.keyboard.type("lucide:search");
  await expect(searchIcon(page)).toBeVisible();
  await expect(page).toHaveURL(/q=lucide%3Asearch/);
  await page.getByRole("button", { name: "切换明暗主题", exact: true }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.locator(".primary-search")).toHaveCSS(
    "background-color",
    "rgb(36, 39, 42)",
  );
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(searchIcon(page)).toBeVisible();
});

test("mobile collection navigation and detail fit without horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(cards(page).first()).toBeVisible();
  const collectionMenu = page.getByRole("button", { name: "打开图标集筛选" });
  await collectionMenu.click();
  const drawer = page.getByRole("dialog", { name: "图标集筛选", exact: true });
  await expect(drawer).toBeVisible();
  const drawerBounds = await drawer.boundingBox();
  expect(drawerBounds!.width).toBeGreaterThan(260);
  expect(drawerBounds!.width).toBeLessThan(390);
  const firstNavigation = drawer
    .locator(".workspace-nav")
    .getByRole("button", { name: "全部图标", exact: true });
  const lastCollection = drawer.locator(".collection-item").last();
  await firstNavigation.focus();
  await page.keyboard.press("Shift+Tab");
  await expect(lastCollection).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(firstNavigation).toBeFocused();
  await expect(
    drawer.getByRole("textbox", { name: "搜索图标集", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).not.toBeVisible();
  await expect(collectionMenu).toBeFocused();
  await collectionMenu.click();
  await expect(
    drawer.getByRole("textbox", { name: "搜索图标集", exact: true }),
  ).toBeVisible();
  await drawer
    .getByRole("textbox", { name: "搜索图标集", exact: true })
    .fill("Lucide");
  await drawer.getByTitle(/^Lucide ·/).click();
  await expect(drawer).not.toBeVisible();
  await enterQuery(page, "搜索");
  await expect(searchIcon(page)).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await searchIcon(page).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  expect(
    await dialog.evaluate(
      (element) => element.scrollWidth <= element.clientWidth + 1,
    ),
  ).toBe(true);
  await dialog.getByRole("tab", { name: "TSX", exact: true }).click();
  await expect(dialog.locator("pre")).toContainText("<Image");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await dialog.getByRole("button", { name: "关闭详情" }).click();
  await expect(dialog).not.toBeVisible();
});

test("failed lazy previews expose a working retry action", async ({ page }) => {
  let failPreviews = true;
  await page.route("**/data/*-svg-*.json", async (route) => {
    if (failPreviews)
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: "{}",
      });
    else await route.continue();
  });
  await page.goto("/?set=lucide&q=search");
  await expect(searchIcon(page)).toBeVisible();
  await expect(page.locator('.inline-notice[role="alert"]')).toContainText(
    "部分图标预览加载失败",
  );
  failPreviews = false;
  await page.getByRole("button", { name: "重试预览", exact: true }).click();
  await expect(searchIcon(page).locator("svg")).toBeVisible();
  await expect(page.locator('.inline-notice[role="alert"]')).toHaveCount(0);
});

test("desktop, dark and mobile visual QA captures", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /hydrat|server.rendered|didn.t match/i.test(message.text())
    )
      errors.push(message.text());
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(
    cards(page).first().locator(".icon-preview > svg"),
  ).toBeVisible();
  await waitForCompleteIndex(page);
  // Wait for application data rather than development-server HMR connections.
  await expect(page.locator(".icon-card .icon-preview > span")).toHaveCount(0);
  await expect(page.locator("nextjs-portal")).toHaveCount(0);
  const desktop = testInfo.outputPath("desktop.png");
  await page.screenshot({ path: desktop, fullPage: true });
  await testInfo.attach("desktop", { path: desktop, contentType: "image/png" });

  await page.getByRole("button", { name: "切换明暗主题", exact: true }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  const dark = testInfo.outputPath("dark.png");
  await page.screenshot({ path: dark, fullPage: true });
  await testInfo.attach("dark", { path: dark, contentType: "image/png" });

  await page.getByRole("button", { name: "切换明暗主题", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    cards(page).first().locator(".icon-preview > svg"),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  const mobile = testInfo.outputPath("mobile.png");
  await page.screenshot({ path: mobile, fullPage: true });
  await testInfo.attach("mobile", { path: mobile, contentType: "image/png" });
  expect(errors).toEqual([]);
});
