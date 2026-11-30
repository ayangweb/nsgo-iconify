import { expect, test, type Locator, type Page } from "@playwright/test";

const FAVORITES_KEY = "nsgo-iconify:favorites:v1";
const searchInput = (page: Page) =>
  page.getByRole("searchbox", { name: "搜索图标和图标集", exact: true });
const resultType = (page: Page, name: "图标" | "图标集") =>
  page.getByRole("tab", { name, exact: true });
const icon = (page: Page, id: string) =>
  page.getByRole("button", { name: `查看 ${id}`, exact: true });
const collectionNames = (scope: Locator) =>
  scope.locator(".collection-item > span:first-child").allTextContents();

async function enterQuery(page: Page, query: string) {
  await searchInput(page).fill(query);
  await expect
    .poll(() => new URL(page.url()).searchParams.get("q"))
    .toBe(query || null);
}

async function expectBrowsing(page: Page, title: string, prefix: string) {
  await expect(searchInput(page)).toHaveValue("");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(page.getByRole("tablist", { name: "搜索结果类型" })).toHaveCount(0);
  await expect
    .poll(() => new URL(page.url()).searchParams.get("set"))
    .toBe(prefix || null);
  await expect
    .poll(() => new URL(page.url()).searchParams.get("q"))
    .toBeNull();
}

async function expectNoHorizontalOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
}

async function toolbarGeometry(page: Page) {
  const bounds = await page.locator(".results-toolbar").boundingBox();
  expect(bounds).not.toBeNull();
  return { top: bounds!.y, height: bounds!.height };
}

async function expectToolbarGeometry(
  page: Page,
  expected: { top: number; height: number },
) {
  const actual = await toolbarGeometry(page);
  expect(Math.abs(actual.top - expected.top)).toBeLessThanOrEqual(1);
  expect(Math.abs(actual.height - expected.height)).toBeLessThanOrEqual(1);
}

test("the complete sidebar and its scroll position stay fixed throughout search", async ({
  page,
}) => {
  await page.goto("/?set=lucide");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lucide");
  const sidebar = page.locator(".desktop-sidebar");
  const list = sidebar.locator(".collection-list");
  const manifest = await (await page.request.get("/data/manifest.json")).json();
  const names = manifest.collections.map((collection: { name: string }) => collection.name);
  await expect.poll(() => collectionNames(sidebar)).toEqual(names);
  const toolbar = await toolbarGeometry(page);
  const scrollTop = await list.evaluate((element) => {
    element.scrollTop = 1100;
    return element.scrollTop;
  });
  expect(scrollTop).toBeGreaterThan(0);

  const expectStableSidebar = async () => {
    expect(await collectionNames(sidebar)).toEqual(names);
    await expect(sidebar.locator(".collection-heading")).toContainText(String(names.length));
    expect(await list.evaluate((element) => element.scrollTop)).toBe(scrollTop);
    await expectToolbarGeometry(page, toolbar);
  };

  await enterQuery(page, "Lucide");
  await expectStableSidebar();
  await resultType(page, "图标集").click();
  await expect(page.getByRole("button", { name: "浏览图标集 Lucide Lab", exact: true })).toBeVisible();
  await expectStableSidebar();
  await enterQuery(page, "zxqv9876-no-such-collection");
  await expect(page.getByText("没有匹配的图标集", { exact: true })).toBeVisible();
  await expectStableSidebar();
  await resultType(page, "图标").click();
  await expectStableSidebar();
  await page.getByRole("button", { name: "清空搜索", exact: true }).click();
  await expectBrowsing(page, "Lucide", "lucide");
  await expectStableSidebar();
  await enterQuery(page, "tabler:search");
  await searchInput(page).press("Escape");
  await expectBrowsing(page, "Lucide", "lucide");
  await expectStableSidebar();
});

test("global search can leave a collection and restore it by clearing or Escape", async ({
  page,
}) => {
  await page.goto("/?set=lucide");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lucide");
  await enterQuery(page, "tabler:search");
  await expect(icon(page, "tabler:search")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("搜索结果");
  expect(new URL(page.url()).searchParams.get("set")).toBe("lucide");
  await page.getByRole("button", { name: "清空搜索", exact: true }).click();
  await expectBrowsing(page, "Lucide", "lucide");
  await expect(page.locator("#icon-results")).toHaveAttribute("aria-busy", "false");
  expect(
    await page.locator('#icon-results [aria-label^="查看 "]').evaluateAll((buttons) =>
      buttons.every((button) => button.getAttribute("aria-label")?.startsWith("查看 lucide:")),
    ),
  ).toBe(true);

  await enterQuery(page, "tabler:search");
  await expect(icon(page, "tabler:search")).toBeVisible();
  await searchInput(page).press("Escape");
  await expectBrowsing(page, "Lucide", "lucide");
  await expect(searchInput(page)).toBeFocused();
});

test("favorites remain the return context and selecting a collection opens all its icons", async ({
  page,
}) => {
  await page.addInitScript((key) => {
    localStorage.setItem(key, JSON.stringify(["lucide:heart"]));
  }, FAVORITES_KEY);
  await page.goto("/?set=lucide&view=favorites");
  await expect(icon(page, "lucide:heart")).toBeVisible();
  await expect(page.getByTestId("result-count")).toHaveText("1");
  await enterQuery(page, "tabler:search");
  await expect(icon(page, "tabler:search")).toBeVisible();
  await searchInput(page).press("Escape");
  await expectBrowsing(page, "我的收藏", "lucide");
  await expect(icon(page, "lucide:heart")).toBeVisible();
  await expect(page.getByTestId("result-count")).toHaveText("1");
  expect(new URL(page.url()).searchParams.get("view")).toBe("favorites");

  await enterQuery(page, "Lucide Lab");
  await resultType(page, "图标集").click();
  await page.getByRole("button", { name: "浏览图标集 Lucide Lab", exact: true }).click();
  await expectBrowsing(page, "Lucide Lab", "lucide-lab");
  await expect(page.locator('#icon-results [aria-label^="查看 lucide-lab:"]').first()).toBeVisible();
  expect(new URL(page.url()).searchParams.get("view")).toBeNull();
  await expect(page.getByTestId("result-count")).not.toHaveText("0");
});

test("Escape closes details and settings before it exits search", async ({ page }) => {
  await page.goto("/?set=tabler&q=lucide:search");
  await expect(icon(page, "lucide:search")).toBeVisible();
  await icon(page, "lucide:search").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(searchInput(page)).toHaveValue("lucide:search");

  await page.getByRole("link", { name: "GitHub 仓库", exact: true }).focus();
  await expect(page.getByRole("tooltip", { name: "GitHub 仓库", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await expect(searchInput(page)).toHaveValue("lucide:search");

  const theme = page.getByRole("button", { name: "主题", exact: true });
  await theme.click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.getByRole("menuitemradio", { name: "浅色", exact: true }).hover();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(theme).toBeFocused();
  await expect(searchInput(page)).toHaveValue("lucide:search");
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expectBrowsing(page, "Tabler Icons", "tabler");
});

test("result type survives reload and query edits while a new search starts with icons", async ({
  page,
}) => {
  await page.goto("/?set=lucide&q=Lucide&type=collections");
  await expect(resultType(page, "图标集")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "浏览图标集 Lucide Lab", exact: true })).toBeVisible();
  await page.reload();
  await expect(resultType(page, "图标集")).toHaveAttribute("aria-selected", "true");
  await enterQuery(page, "Tabler");
  await expect(resultType(page, "图标集")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "浏览图标集 Tabler Icons", exact: true })).toBeVisible();
  expect(new URL(page.url()).searchParams.get("type")).toBe("collections");
  await page.getByRole("button", { name: "退出搜索", exact: true }).click();
  await expectBrowsing(page, "Lucide", "lucide");
  expect(new URL(page.url()).searchParams.get("type")).toBeNull();
  await enterQuery(page, "tabler:search");
  await expect(resultType(page, "图标")).toHaveAttribute("aria-selected", "true");
  await expect(icon(page, "tabler:search")).toBeVisible();
});

test("mobile search stays in the results area and the drawer keeps every collection", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?set=lucide");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lucide");
  const toolbar = await toolbarGeometry(page);
  const menu = page.getByRole("button", { name: "打开图标集筛选", exact: true });
  await menu.click();
  const drawer = page.getByRole("dialog", { name: "图标集筛选", exact: true });
  await expect(drawer).toBeVisible();
  const names = await collectionNames(drawer);
  expect(names.length).toBeGreaterThan(250);
  await expect(drawer.getByRole("textbox")).toHaveCount(0);
  await expect(drawer.getByRole("searchbox")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);

  await enterQuery(page, "Lucide");
  await resultType(page, "图标集").click();
  await expect(page.locator("main .collection-result").first()).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveCount(1);
  await expectNoHorizontalOverflow(page);
  await expectToolbarGeometry(page, toolbar);
  await menu.click();
  await expect(drawer).toBeVisible();
  expect(await collectionNames(drawer)).toEqual(names);
  await expect(drawer.locator(".collection-result")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(searchInput(page)).toHaveValue("Lucide");
  await expect(resultType(page, "图标集")).toHaveAttribute("aria-selected", "true");
  await enterQuery(page, "tabler:search");
  await resultType(page, "图标").click();
  await expect(icon(page, "tabler:search")).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectToolbarGeometry(page, toolbar);
  await searchInput(page).press("Escape");
  await expectBrowsing(page, "Lucide", "lucide");
  await expectNoHorizontalOverflow(page);
  await expectToolbarGeometry(page, toolbar);
});
