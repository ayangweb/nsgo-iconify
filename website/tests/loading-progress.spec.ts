import { expect, test, type Page } from "@playwright/test";

const bar = (page: Page) => page.locator(".loading-progress.started");
const grid = (page: Page) => page.locator("#icon-results");
const searchIcon = (page: Page) =>
  page.getByRole("button", { name: "查看 lucide:search", exact: true });

function gate() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => { release = resolve; });
  return { promise, release };
}

async function expectNoPlaceholders(page: Page) {
  await expect(page.locator('[data-slot="skeleton"], .skeleton-grid, .animate-pulse')).toHaveCount(0);
}

async function openReadyHome(page: Page) {
  await page.goto("/");
  await expect(page.locator(".icon-card .icon-preview > svg").first()).toBeVisible();
  await expect(grid(page)).toHaveAttribute("aria-busy", "false");
  await expect(bar(page)).toHaveCount(0);
}

test("the first real icons are present without JavaScript on desktop and mobile", async ({ browser, baseURL }) => {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width, height: 900 } });
    try {
      const page = await context.newPage();
      await page.goto(baseURL!);
      await expect(page.locator(".icon-card .icon-preview > svg").first()).toBeVisible();
      await expectNoPlaceholders(page);
      await expect(bar(page)).toHaveCount(0);
    } finally {
      await context.close();
    }
  }
});

test("a slow foreground preview keeps real content and finishes the shared bar", async ({ page }) => {
  await openReadyHome(page);
  const first = page.locator('.icon-card [aria-label^="查看 "]').first();
  const previous = await first.getAttribute("aria-label");
  const pending = gate();
  let requests = 0;
  await page.route("**/data/json/lucide-svg-*.json.br", async (route) => {
    requests++;
    await pending.promise;
    await route.continue();
  });
  try {
    await page.getByRole("searchbox").fill("lucide:search");
    await expect.poll(() => requests).toBeGreaterThan(0);
    await expect(bar(page)).toBeVisible();
    await expect(grid(page)).toHaveAttribute("aria-busy", "true");
    await expect(first).toHaveAttribute("aria-label", previous!);
    await expect(page.locator(".icon-card .icon-preview > svg").first()).toBeVisible();
    await expectNoPlaceholders(page);
    pending.release();
    await expect(searchIcon(page).locator(".icon-preview > svg")).toBeVisible();
    await expect(grid(page)).toHaveAttribute("aria-busy", "false");
    await expect(bar(page)).toHaveCount(0);
  } finally {
    pending.release();
  }
});

test("switching away from an unfinished preview releases its foreground progress", async ({ page }) => {
  await openReadyHome(page);
  const pending = gate();
  let requests = 0;
  await page.route("**/data/json/lucide-svg-*.json.br", async (route) => {
    requests++;
    await pending.promise;
    await route.continue();
  });
  try {
    const search = page.getByRole("searchbox");
    await search.fill("lucide:search");
    await expect.poll(() => requests).toBeGreaterThan(0);
    await expect(bar(page)).toBeVisible();
    await search.fill("lucide:heart");
    await page.locator(".workspace-nav").getByRole("button", { name: "全部图标", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("全部图标");
    await expect(search).toHaveValue("");
    await expect(grid(page)).toHaveAttribute("aria-busy", "false");
    // The abandoned network requests are still gated, but no longer block the view.
    await expect(bar(page)).toHaveCount(0);
    await expectNoPlaceholders(page);
    pending.release();
    await expect(page.locator(".icon-card .icon-preview > svg").first()).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("全部图标");
  } finally {
    pending.release();
  }
});

test("failed previews end progress and retry restores the requested SVG", async ({ page }) => {
  await openReadyHome(page);
  let fail = true;
  await page.route("**/data/json/lucide-svg-*.json.br", (route) => fail
    ? route.fulfill({ status: 503, contentType: "application/json", body: "{}" })
    : route.continue());
  await page.getByRole("searchbox").fill("lucide:search");
  await expect(page.locator('.inline-notice[role="alert"]')).toContainText("部分图标预览加载失败");
  await expect(bar(page)).toHaveCount(0);
  await expectNoPlaceholders(page);
  fail = false;
  await page.getByRole("button", { name: "重试预览", exact: true }).click();
  await expect(searchIcon(page).locator(".icon-preview > svg")).toBeVisible();
  await expect(grid(page)).toHaveAttribute("aria-busy", "false");
  await expect(bar(page)).toHaveCount(0);
  await expect(page.locator('.inline-notice[role="alert"]')).toHaveCount(0);
});

test("failed collection indexes stop foreground progress and can be retried", async ({ page }) => {
  let fail = true;
  await page.route("**/data/json/tabler-index.*.json.br", (route) => fail
    ? route.fulfill({ status: 503, contentType: "application/json", body: "{}" })
    : route.continue());
  await page.goto("/?q=tabler:search");
  await expect(page.locator('.inline-notice[role="alert"]')).toContainText("1 个图标集索引加载失败");
  await expect(grid(page)).toHaveAttribute("aria-busy", "false");
  await expect(bar(page)).toHaveCount(0);
  await expectNoPlaceholders(page);
  fail = false;
  await page.getByRole("button", { name: "重试加载", exact: true }).click();
  await expect(page.getByRole("button", { name: "查看 tabler:search", exact: true }).locator(".icon-preview > svg")).toBeVisible();
  await expect(grid(page)).toHaveAttribute("aria-busy", "false");
  await expect(bar(page)).toHaveCount(0);
});

test("locale actions share the bar and release it after success or failure", async ({ page }) => {
  await openReadyHome(page);
  const pending = gate();
  let actions = 0;
  let fail = false;
  await page.route("**/*", async (route) => {
    if (!route.request().headers()["next-action"]) return route.continue();
    actions++;
    if (fail) return route.abort();
    await pending.promise;
    await route.continue();
  });
  try {
    await page.getByRole("button", { name: "界面语言", exact: true }).click();
    await page.getByRole("menuitemradio", { name: "English", exact: true }).click();
    await expect.poll(() => actions).toBe(1);
    await expect(bar(page)).toBeVisible();
    pending.release();
    await expect(page.locator("html")).toHaveAttribute("lang", "en-US");
    await expect(bar(page)).toHaveCount(0);
    fail = true;
    await page.getByRole("button", { name: "Language", exact: true }).click();
    await page.getByRole("menuitemradio", { name: "简体中文", exact: true }).click();
    await expect.poll(() => actions).toBe(2);
    await expect(page.getByRole("button", { name: "Language", exact: true })).toBeEnabled();
    await expect(page.locator("html")).toHaveAttribute("lang", "en-US");
    await expect(bar(page)).toHaveCount(0);
    await expectNoPlaceholders(page);
  } finally {
    pending.release();
  }
});

test("returning home from a missing route tracks the pending navigation", async ({ page }) => {
  const pending = gate();
  let requests = 0;
  await page.route("**/*", async (route) => {
    const request = route.request();
    if (new URL(request.url()).pathname !== "/" || request.headers().rsc !== "1") return route.continue();
    requests++;
    await pending.promise;
    await route.continue();
  });
  try {
    await page.goto("/missing-icon-page");
    await page.getByRole("link", { name: "探索全部图标", exact: true }).click();
    await expect.poll(() => requests).toBeGreaterThan(0);
    await expect(bar(page)).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("这个页面暂时没有图标");
    await expectNoPlaceholders(page);
    pending.release();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("全部图标");
    await expect(page.locator(".icon-card .icon-preview > svg").first()).toBeVisible();
    await expect(bar(page)).toHaveCount(0);
  } finally {
    pending.release();
  }
});

test("a cached foreground result that resolves before the delay never flashes the bar", async ({ page }) => {
  await openReadyHome(page);
  const first = page.locator('.icon-card [aria-label^="查看 "]').first();
  const label = await first.getAttribute("aria-label");
  const id = label!.slice("查看 ".length);
  await page.clock.install({ time: new Date("2026-12-03T00:00:00Z") });
  await page.clock.pauseAt(new Date("2026-12-03T00:00:01Z"));
  await page.evaluate(() => {
    Object.assign(window, { progressStarts: 0 });
    new MutationObserver(() => {
      if (document.querySelector(".loading-progress.started"))
        Reflect.set(window, "progressStarts", Reflect.get(window, "progressStarts") + 1);
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
  });
  await page.getByRole("searchbox").fill(id);
  // Fire the search debounce while keeping the later progress-display timer paused.
  await page.clock.runFor(100);
  await expect(page.getByRole("button", { name: label!, exact: true })).toBeVisible();
  await expect(grid(page)).toHaveAttribute("aria-busy", "false");
  await page.clock.runFor(1000);
  expect(await page.evaluate(() => Reflect.get(window, "progressStarts"))).toBe(0);
  await expect(bar(page)).toHaveCount(0);
});
