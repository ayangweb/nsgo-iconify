import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

type Collection = { prefix: string; name: string; count: number };
const { collections } = JSON.parse(readFileSync(new URL("../public/data/manifest.json", import.meta.url), "utf8")) as {
  collections: Collection[];
};
const collection = (prefix: string) => collections.find((entry) => entry.prefix === prefix)!;
const bar = (page: Page) => page.locator(".loading-progress.started");
const grid = (page: Page) => page.locator("#icon-results");
const count = (entry: Collection) => entry.count.toLocaleString("en-US");
const choose = (page: Page, entry: Collection) => page
  .locator(".desktop-sidebar .collection-item")
  .filter({ hasText: new RegExp(`^${entry.name}\\s*[\\d,]+\\s*$`) })
  .click();

function gate() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => { release = resolve; });
  return { promise, release };
}

function readSnapshot() {
  const cards = [...document.querySelectorAll("#icon-results .icon-card")];
  return {
    title: document.querySelector("#results-title")?.textContent?.trim(),
    count: document.querySelector('[data-testid="result-count"]')?.textContent?.trim(),
    ids: cards.map((card) => card.querySelector("button[data-icon-id]")?.getAttribute("data-icon-id")),
    previews: cards.filter((card) => card.querySelector(".icon-preview > svg")).length,
  };
}

async function expectRetainedSnapshot(page: Page, previous: ReturnType<typeof readSnapshot>) {
  const current = await page.evaluate(readSnapshot);
  expect(current.title).toBe(previous.title);
  expect(current.count).toBe(previous.count);
  expect(current.ids.length).toBeGreaterThan(0);
  // An error notice reduces the virtual viewport height, so its last row can
  // unmount while the same collection and ordered results remain displayed.
  expect(current.ids).toEqual(previous.ids.slice(0, current.ids.length));
  expect(current.previews).toBe(current.ids.length);
}

async function expectCollection(page: Page, entry: Collection) {
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(entry.name);
  await expect(page.getByTestId("result-count")).toHaveText(count(entry));
  await expect.poll(async () => {
    const snapshot = await page.evaluate(readSnapshot);
    return snapshot.ids.length > 0 && snapshot.ids.every((id) => id?.startsWith(`${entry.prefix}:`)) &&
      snapshot.previews === snapshot.ids.length;
  }).toBe(true);
}

async function openLucide(page: Page) {
  const source = collection("lucide");
  await page.goto("/?set=lucide");
  await expectCollection(page, source);
  await expect(grid(page)).toHaveAttribute("aria-busy", "false");
  await expect(bar(page)).toHaveCount(0);
  return page.evaluate(readSnapshot);
}

async function observeAtomicViews(page: Page, allowed: Collection[]) {
  await page.evaluate((entries) => {
    const invalid: string[] = [];
    Object.assign(window, { mixedCollectionViews: invalid });
    new MutationObserver(() => {
      const title = document.querySelector("#results-title")?.textContent?.trim();
      const total = document.querySelector('[data-testid="result-count"]')?.textContent?.trim();
      const cards = [...document.querySelectorAll("#icon-results .icon-card")];
      const ids = cards.map((card) => card.querySelector("button[data-icon-id]")?.getAttribute("data-icon-id"));
      const entry = entries.find((item) => item.name === title);
      if (!entry || total !== entry.count.toLocaleString("en-US") || !ids.length ||
          ids.some((id) => !id?.startsWith(`${entry.prefix}:`)) ||
          cards.some((card) => !card.querySelector(".icon-preview > svg"))) {
        invalid.push(JSON.stringify({ title, total, ids }));
      }
    }).observe(document.querySelector("main")!, { subtree: true, childList: true, attributes: true, characterData: true });
  }, allowed);
}

async function expectNoMixedViews(page: Page) {
  expect(await page.evaluate(() => Reflect.get(window, "mixedCollectionViews"))).toEqual([]);
  await expect(page.locator('[data-slot="skeleton"], .skeleton-grid, .animate-pulse')).toHaveCount(0);
}

async function observeProgressStarts(page: Page) {
  await page.evaluate(() => {
    let started = false;
    Object.assign(window, { collectionProgressStarts: 0 });
    new MutationObserver(() => {
      const next = !!document.querySelector(".loading-progress.started");
      if (next && !started)
        Reflect.set(window, "collectionProgressStarts", Reflect.get(window, "collectionProgressStarts") + 1);
      started = next;
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
  });
}

async function expectProgressStart(page: Page, starts: number) {
  await expect(bar(page)).toBeVisible({ timeout: 5000 });
  await expect.poll(() => page.evaluate(() => Reflect.get(window, "collectionProgressStarts"))).toBe(starts);
}

/**
 * A quick request keeps its bar up only for the minimum feedback interval, so
 * polling the live DOM after the click can miss it. Observe the transition instead.
 */
async function expectObservedProgress(page: Page) {
  await expect.poll(() => page.evaluate(() => Reflect.get(window, "collectionProgressStarts")))
    .toBeGreaterThan(0);
}

test("each successive cold collection switch starts and finishes its own progress feedback", async ({ page }) => {
  const source = collection("lucide");
  const targets = ["tabler", "mdi", "heroicons"].map(collection);
  const pending = new Map(targets.map((entry) => [entry.prefix, gate()]));
  const requests = new Map<string, number>();
  for (const target of targets) {
    await page.route(`**/data/json/${target.prefix}-svg-*.json.br`, async (route) => {
      requests.set(target.prefix, (requests.get(target.prefix) ?? 0) + 1);
      await pending.get(target.prefix)!.promise;
      await route.continue();
    });
  }
  try {
    await openLucide(page);
    await observeAtomicViews(page, [source, ...targets]);
    await observeProgressStarts(page);
    for (const [index, target] of targets.entries()) {
      const previous = await page.evaluate(readSnapshot);
      await choose(page, target);
      await expect.poll(() => requests.get(target.prefix) ?? 0).toBeGreaterThan(0);
      await expectProgressStart(page, index + 1);
      await expect(grid(page)).toHaveAttribute("aria-busy", "true");
      expect(await page.evaluate(readSnapshot)).toEqual(previous);

      pending.get(target.prefix)!.release();
      await expectCollection(page, target);
      await expect(grid(page)).toHaveAttribute("aria-busy", "false");
      await expect(bar(page)).toHaveCount(0);
      await expectNoMixedViews(page);
    }
  } finally {
    for (const request of pending.values()) request.release();
  }
});

test("every cached collection selection shows progress through repeated A to B round trips", async ({ page }) => {
  const source = collection("lucide");
  const target = collection("tabler");
  const firstPreview = gate();
  let firstChunkRequests = 0;
  page.on("request", (request) => {
    if (/\/(?:lucide|tabler)-svg-0\./.test(request.url())) firstChunkRequests++;
  });
  await page.route("**/data/json/tabler-svg-*.json.br", async (route) => {
    await firstPreview.promise;
    await route.continue();
  });
  try {
    await openLucide(page);
    await observeAtomicViews(page, [source, target]);
    await observeProgressStarts(page);

    // Hold the first trip until its feedback is visible, then exercise only
    // cached selections. This distinguishes the first switch from every return.
    await choose(page, target);
    await expectProgressStart(page, 1);
    firstPreview.release();
    await expectCollection(page, target);
    await expect(grid(page)).toHaveAttribute("aria-busy", "false");
    await expect(bar(page)).toHaveCount(0);
    const warmRequests = firstChunkRequests;
    expect(warmRequests).toBeGreaterThan(0);
    await page.clock.install({ time: new Date("2026-12-03T00:00:00Z") });
    await page.clock.pauseAt(new Date("2026-12-03T00:00:01Z"));

    for (const [index, next] of [source, target, source, target].entries()) {
      await test.step(`cached selection ${index + 2}: ${next.name}`, async () => {
        await choose(page, next);
        await page.clock.runFor(1);
        await expectProgressStart(page, index + 2);
        await expectCollection(page, next);
        await expect(grid(page)).toHaveAttribute("aria-busy", "false");
        await page.clock.runFor(1000);
        await expect(bar(page)).toHaveCount(0);
        expect(firstChunkRequests).toBe(warmRequests);
        await expectNoMixedViews(page);
      });
    }
  } finally {
    firstPreview.release();
  }
});

test("cached switches restart the real progress driver during its previous finish animation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const source = collection("lucide");
  const target = collection("tabler");
  const firstPreview = gate();
  await page.route("**/data/json/tabler-svg-*.json.br", async (route) => {
    await firstPreview.promise;
    await route.continue();
  });
  try {
    await openLucide(page);
    await choose(page, target);
    await expect(bar(page)).toBeVisible();
    firstPreview.release();
    await expectCollection(page, target);
    await expect(grid(page)).toHaveAttribute("aria-busy", "false");
    await expect(bar(page)).toHaveCount(0);
    await observeAtomicViews(page, [source, target]);
    await observeProgressStarts(page);
    await page.clock.install({ time: new Date("2026-12-03T00:00:00Z") });
    await page.clock.pauseAt(new Date("2026-12-03T00:00:01Z"));

    for (const [index, next] of [source, target, source, target, source].entries()) {
      await test.step(`restart during finish animation ${index + 1}: ${next.name}`, async () => {
        await choose(page, next);
        await page.clock.runFor(1);
        await expectProgressStart(page, index + 1);
        // Cache hits commit usable content immediately; only feedback has a
        // minimum display duration, independently of the content transaction.
        await expectCollection(page, next);
        await expect(grid(page)).toHaveAttribute("aria-busy", "false");
        await expect(bar(page)).toBeVisible();
        await page.clock.runFor(99);
        await expect(bar(page)).toBeVisible();
        await page.clock.runFor(100);
        await expect(bar(page)).toHaveCount(0);
        const finished = page.locator(".loading-progress.finished");
        await expect(finished).toHaveCount(1);
        // Its CSS fade lasts longer than the 200 ms feedback interval. The
        // next iteration starts before that preceding animation can finish.
        expect(await finished.evaluate((element) => Number(getComputedStyle(element).opacity))).toBeGreaterThan(0);
        await expectNoMixedViews(page);
      });
    }
  } finally {
    firstPreview.release();
  }
});

test("returning to an uncommitted server collection restarts loading until its index arrives", async ({ page }) => {
  const source = collection("lucide");
  const rejected = collection("tabler");
  const pendingIndex = gate();
  let sourceIndexes = 0;
  await page.route("**/data/json/lucide-index.*.json.br", async (route) => {
    sourceIndexes++;
    await pendingIndex.promise;
    await route.continue();
  });
  await page.route("**/data/json/tabler-index.*.json.br", (route) => route.fulfill({
    status: 503,
    contentType: "application/json",
    body: "{}",
  }));
  try {
    await openLucide(page);
    await expect.poll(() => sourceIndexes).toBe(1);
    await expect(page.locator('.inline-notice[role="alert"]')).toContainText("1 个图标集索引加载失败");
    await observeAtomicViews(page, [source]);
    await choose(page, rejected);
    await expect(bar(page)).toBeVisible();
    await expect(grid(page)).toHaveAttribute("aria-busy", "false");
    await expect(bar(page)).toHaveCount(0);
    await expectCollection(page, source);
    const previous = await page.evaluate(readSnapshot);

    await choose(page, source);
    await expect(bar(page)).toBeVisible();
    await expect(grid(page)).toHaveAttribute("aria-busy", "true");
    expect(await page.evaluate(readSnapshot)).toEqual(previous);
    expect(sourceIndexes).toBe(1);
    pendingIndex.release();

    await expectCollection(page, source);
    await expect(grid(page)).toHaveAttribute("aria-busy", "false");
    await expect(bar(page)).toHaveCount(0);
    await expectNoMixedViews(page);
  } finally {
    pendingIndex.release();
  }
});

test("a cold collection commits its title, total and real icons together after index and SVG loading", async ({ page }) => {
  const source = collection("lucide");
  const target = collection("tabler");
  const indexGate = gate();
  const svgGate = gate();
  let indexes = 0;
  let previews = 0;
  await page.route("**/data/json/tabler-index.*.json.br", async (route) => {
    indexes++;
    await indexGate.promise;
    await route.continue();
  });
  await page.route("**/data/json/tabler-svg-*.json.br", async (route) => {
    previews++;
    await svgGate.promise;
    await route.continue();
  });
  try {
    const previous = await openLucide(page);
    await observeAtomicViews(page, [source, target]);
    await choose(page, target);
    await expect.poll(() => indexes).toBeGreaterThan(0);
    await expect(bar(page)).toBeVisible();
    await expect(grid(page)).toHaveAttribute("aria-busy", "true");
    expect(await page.evaluate(readSnapshot)).toEqual(previous);

    indexGate.release();
    await expect.poll(() => previews).toBeGreaterThan(0);
    await expect(bar(page)).toBeVisible();
    await expect(grid(page)).toHaveAttribute("aria-busy", "true");
    expect(await page.evaluate(readSnapshot)).toEqual(previous);

    svgGate.release();
    await expectCollection(page, target);
    await expect(grid(page)).toHaveAttribute("aria-busy", "false");
    await expect(bar(page)).toHaveCount(0);
    await expectNoMixedViews(page);
  } finally {
    indexGate.release();
    svgGate.release();
  }
});

test("rapid collection switches keep the latest request busy when older SVG requests finish", async ({ page }) => {
  const source = collection("lucide");
  const older = collection("tabler");
  const latest = collection("mdi");
  const olderGate = gate();
  const latestGate = gate();
  let olderPreviews = 0;
  let latestPreviews = 0;
  await page.route("**/data/json/tabler-svg-*.json.br", async (route) => {
    olderPreviews++;
    await olderGate.promise;
    await route.continue();
  });
  await page.route("**/data/json/mdi-svg-*.json.br", async (route) => {
    latestPreviews++;
    await latestGate.promise;
    await route.continue();
  });
  try {
    const previous = await openLucide(page);
    await observeAtomicViews(page, [source, latest]);
    await choose(page, older);
    await expect.poll(() => olderPreviews).toBeGreaterThan(0);
    await expect(bar(page)).toBeVisible();
    await choose(page, latest);
    await expect.poll(() => latestPreviews).toBeGreaterThan(0);
    expect(await page.evaluate(readSnapshot)).toEqual(previous);

    const oldResponse = page.waitForResponse((response) => response.url().includes("/tabler-svg-"));
    olderGate.release();
    await (await oldResponse).finished();
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    expect(await page.evaluate(readSnapshot)).toEqual(previous);
    await expect(bar(page)).toBeVisible();
    await expect(grid(page)).toHaveAttribute("aria-busy", "true");

    latestGate.release();
    await expectCollection(page, latest);
    await expect(grid(page)).toHaveAttribute("aria-busy", "false");
    await expect(bar(page)).toHaveCount(0);
    await expectNoMixedViews(page);
  } finally {
    olderGate.release();
    latestGate.release();
  }
});

test("returning to the ready collection ignores a later preview from the abandoned collection", async ({ page }) => {
  const source = collection("lucide");
  const abandoned = collection("tabler");
  const pending = gate();
  let previews = 0;
  await page.route("**/data/json/tabler-svg-*.json.br", async (route) => {
    previews++;
    await pending.promise;
    await route.continue();
  });
  try {
    await openLucide(page);
    await observeAtomicViews(page, [source]);
    await choose(page, abandoned);
    await expect.poll(() => previews).toBeGreaterThan(0);
    await expect(bar(page)).toBeVisible();
    await page.clock.install({ time: new Date("2026-12-03T00:00:00Z") });
    await page.clock.pauseAt(new Date("2026-12-03T00:00:01Z"));
    await choose(page, source);
    await page.clock.runFor(1);
    await expect(bar(page)).toBeVisible();
    await expectCollection(page, source);
    await expect(grid(page)).toHaveAttribute("aria-busy", "false");
    // The abandoned Tabler request remains gated when Lucide becomes usable.
    await page.clock.runFor(1000);
    await expect(bar(page)).toHaveCount(0);

    await page.evaluate(() => {
      Object.assign(window, { collectionProgressRestarts: 0 });
      new MutationObserver(() => {
        if (document.querySelector(".loading-progress.started"))
          Reflect.set(window, "collectionProgressRestarts", Reflect.get(window, "collectionProgressRestarts") + 1);
      }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
    });
    const staleResponse = page.waitForResponse((response) => response.url().includes("/tabler-svg-"));
    pending.release();
    await (await staleResponse).finished();
    // Advance any delayed progress timer deterministically after the old response.
    await page.clock.runFor(1000);
    await expectCollection(page, source);
    await expect(grid(page)).toHaveAttribute("aria-busy", "false");
    await expect(bar(page)).toHaveCount(0);
    expect(await page.evaluate(() => Reflect.get(window, "collectionProgressRestarts"))).toBe(0);
    await expectNoMixedViews(page);
  } finally {
    pending.release();
  }
});

for (const stage of ["index", "svg"] as const) {
  test(`a failed collection ${stage} preserves the complete previous view and retry commits the target`, async ({ page }) => {
    const source = collection("lucide");
    const target = collection("tabler");
    const requestGate = gate();
    let fail = true;
    const pattern = stage === "index"
      ? "**/data/json/tabler-index.*.json.br"
      : "**/data/json/tabler-svg-*.json.br";
    await page.route(pattern, async (route) => {
      if (!fail) return route.continue();
      await requestGate.promise;
      await route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    });
    try {
      const previous = await openLucide(page);
      await observeAtomicViews(page, [source, target]);
      await choose(page, target);
      await expect(bar(page)).toBeVisible();
      expect(await page.evaluate(readSnapshot)).toEqual(previous);
      requestGate.release();

      const message = stage === "index" ? "1 个图标集索引加载失败" : "部分图标预览加载失败";
      await expect(page.locator('.inline-notice[role="alert"]')).toContainText(message);
      await expect(bar(page)).toHaveCount(0);
      await expect(grid(page)).toHaveAttribute("aria-busy", "false");
      await expectRetainedSnapshot(page, previous);

      fail = false;
      await observeProgressStarts(page);
      await page.getByRole("button", { name: stage === "index" ? "重试加载" : "重试预览", exact: true }).click();
      await expectObservedProgress(page);
      await expectCollection(page, target);
      await expect(grid(page)).toHaveAttribute("aria-busy", "false");
      await expect(bar(page)).toHaveCount(0);
      await expect(page.locator('.inline-notice[role="alert"]')).toHaveCount(0);
      await expectNoMixedViews(page);
    } finally {
      requestGate.release();
    }
  });
}

test("retrying a background index preserves the ready collection and its search worker", async ({ page }) => {
  await page.addInitScript(() => {
    const NativeWorker = window.Worker;
    Object.assign(window, { searchWorkerCreations: 0 });
    window.Worker = class extends NativeWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        Reflect.set(window, "searchWorkerCreations", Reflect.get(window, "searchWorkerCreations") + 1);
      }
    };
  });
  const pending = gate();
  let requests = 0;
  await page.route("**/data/json/tabler-index.*.json.br", async (route) => {
    requests++;
    if (requests === 1) return route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    await pending.promise;
    await route.continue();
  });
  try {
    await openLucide(page);
    await expect(page.locator('.inline-notice[role="alert"]')).toContainText("1 个图标集索引加载失败");
    const previous = await page.evaluate(readSnapshot);
    await observeAtomicViews(page, [collection("lucide")]);
    await page.getByRole("button", { name: "重试加载", exact: true }).click();
    await expect.poll(() => requests).toBe(2);
    await expect(grid(page)).toHaveAttribute("aria-busy", "false");
    await expect(bar(page)).toHaveCount(0);
    const retrying = await page.evaluate(readSnapshot);
    expect(retrying.title).toBe(previous.title);
    expect(retrying.count).toBe(previous.count);
    // Clearing the notice can expose another virtual row of the same results.
    expect(retrying.ids.slice(0, previous.ids.length)).toEqual(previous.ids);
    expect(retrying.previews).toBe(retrying.ids.length);
    expect(await page.evaluate(() => Reflect.get(window, "searchWorkerCreations"))).toBe(1);

    pending.release();
    await expect(page.locator('.inline-notice[role="alert"]')).toHaveCount(0);
    await expectCollection(page, collection("lucide"));
    await expect(grid(page)).toHaveAttribute("aria-busy", "false");
    await expect(bar(page)).toHaveCount(0);
    expect(await page.evaluate(() => Reflect.get(window, "searchWorkerCreations"))).toBe(1);
    await expectNoMixedViews(page);
  } finally {
    pending.release();
  }
});
