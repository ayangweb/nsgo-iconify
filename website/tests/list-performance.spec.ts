import { expect, test, type Page } from "@playwright/test";

interface ResultTransfer {
  records: number;
  offset: number;
}

declare global {
  interface Window {
    iconResultTransfers: ResultTransfer[];
  }
}

async function expectVisiblePreviews(page: Page) {
  await expect
    .poll(() =>
      page.locator("#icon-results").evaluate((element) => {
        const viewport = element.getBoundingClientRect();
        const cards = [...element.querySelectorAll(".icon-card")].filter((card) => {
          const bounds = card.getBoundingClientRect();
          return bounds.bottom > viewport.top && bounds.top < viewport.bottom;
        });
        return cards.length > 0 && cards.every((card) => card.querySelector(".icon-preview > svg"));
      }),
    )
    .toBe(true);
}

test("deep pagination transfers new pages and keeps scrolling and refresh bounded", async ({
  page,
}) => {
  const errors: string[] = [];
  const previewRequests = new Map<string, number>();
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (!request.url().includes("-svg-")) return;
    previewRequests.set(request.url(), (previewRequests.get(request.url()) ?? 0) + 1);
  });
  await page.addInitScript(() => {
    window.iconResultTransfers = [];
    const NativeWorker = window.Worker;
    window.Worker = class extends NativeWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        this.addEventListener("message", ({ data }) => {
          if (data?.type === "results")
            window.iconResultTransfers.push({
              records: data.icons.length,
              offset: data.offset ?? 0,
            });
        });
      }
    };
  });

  // This collection spans many pages, and the full manifest contains >500,000 icons.
  await page.goto("/?set=mdi");
  await expect(page.locator(".icon-card").first()).toBeVisible();
  await expect(page.locator(".index-status")).toContainText("索引就绪", {
    timeout: 90_000,
  });
  await expect(page.locator("#icon-results")).toHaveAttribute("aria-busy", "false");
  await expectVisiblePreviews(page);
  const initialPreviewUrls = [...previewRequests.keys()];
  await page.evaluate(() => { window.iconResultTransfers = []; });

  const grid = page.locator("#icon-results");
  let maxCards = await page.locator(".icon-card").count();
  for (let pageIndex = 0; pageIndex < 10; pageIndex++) {
    const previousHeight = await grid.evaluate((element) => {
      const height = element.querySelector(".virtual-grid")!.getBoundingClientRect().height;
      element.scrollTop = element.scrollHeight - element.clientHeight - 120;
      return height;
    });
    await expect.poll(() => grid.locator(".virtual-grid").evaluate((element) => element.getBoundingClientRect().height)).toBeGreaterThan(previousHeight);
    await expect(grid).toHaveAttribute("aria-busy", "false");
    maxCards = Math.max(maxCards, await page.locator(".icon-card").count());
  }

  const transfers = await page.evaluate(() => window.iconResultTransfers);
  const appended = transfers.filter((message) => message.records > 0);
  expect(appended.length).toBeGreaterThanOrEqual(10);
  // Pagination must not serialize every already loaded icon again.
  expect(appended.every((message) => message.records <= 600 && message.offset > 0)).toBe(true);
  expect(appended.reduce((sum, message) => sum + message.records, 0)).toBeLessThanOrEqual(6_600);
  expect(maxCards).toBeLessThan(160);
  await expectVisiblePreviews(page);

  // Returning to loaded rows should reuse their SVG chunks and keep a short DOM.
  for (const top of [4_000, 8_000, 2_000, 0]) {
    await grid.evaluate((element, value) => { element.scrollTop = value; }, top);
    await expectVisiblePreviews(page);
    expect(await page.locator(".icon-card").count()).toBeLessThan(160);
  }
  for (const url of initialPreviewUrls) expect(previewRequests.get(url)).toBe(1);

  // A query entered at a deep offset must expose the first result immediately.
  await grid.evaluate((element) => { element.scrollTop = 12_000; });
  const search = page.getByRole("searchbox", { name: "搜索图标和图标集", exact: true });
  await search.fill("tabler:search");
  await expect(page.getByRole("button", { name: "查看 tabler:search", exact: true })).toBeVisible();
  await expect(grid).toHaveAttribute("aria-busy", "false");
  expect(await grid.evaluate((element) => element.scrollTop)).toBe(0);
  await expectVisiblePreviews(page);
  await search.press("Escape");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Material Design Icons");
  await expect(grid).toHaveAttribute("aria-busy", "false");
  await expectVisiblePreviews(page);
  expect(await grid.evaluate((element) => element.scrollTop)).toBe(0);
  expect(errors).toEqual([]);
});
