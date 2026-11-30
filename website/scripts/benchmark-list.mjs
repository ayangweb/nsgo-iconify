import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";

// Run against an already running production server after a full data export.
// node scripts/benchmark-list.mjs --label before --output test-results/list-before.json
const { values } = parseArgs({
  options: {
    url: {
      type: "string",
      default: process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3100",
    },
    label: { type: "string", default: "current" },
    output: { type: "string", default: "test-results/list-benchmark.json" },
  },
});

function describe(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    count: sorted.length,
    total: values.reduce((a, b) => a + b, 0),
    max: sorted.at(-1) || 0,
    p95: sorted[Math.floor(sorted.length * 0.95)] || 0,
  };
}

function summarize(metrics) {
  return {
    commits: metrics.commits,
    explorerRenders: metrics.explorerRenders,
    cardRenders: metrics.cardRenders,
    resultMessages: metrics.resultMessages,
    transferredRecords: metrics.resultMessages.reduce(
      (sum, message) => sum + message.records,
      0,
    ),
    longTasks: describe(metrics.longTasks),
    frames: describe(metrics.frames),
  };
}

const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    // Diagnostic only: fiber flags are React internals, not stable CI gates.
    // Compare on the same React build. Memo wrappers and their function fibers
    // may both contribute to cardRenders.
    let active = false;
    let lastFrame = 0;
    const makeMetrics = () => ({
      commits: 0,
      explorerRenders: 0,
      cardRenders: 0,
      resultMessages: [],
      longTasks: [],
      frames: [],
    });
    let metrics = makeMetrics();
    const walk = (fiber) => {
      if (!fiber) return;
      if (fiber.flags & 1) {
        const props = fiber.memoizedProps;
        if (props && typeof props === "object") {
          if ("manifest" in props && "githubSvg" in props)
            metrics.explorerRenders++;
          if ("icon" in props && "favorite" in props && "onSelect" in props)
            metrics.cardRenders++;
        }
      }
      walk(fiber.child);
      walk(fiber.sibling);
    };
    window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      supportsFiber: true,
      inject: () => 1,
      onCommitFiberUnmount() {},
      onPostCommitFiberRoot() {},
      onCommitFiberRoot(_id, root) {
        if (!active) return;
        metrics.commits++;
        walk(root.current);
      },
    };
    const NativeWorker = window.Worker;
    window.Worker = class extends NativeWorker {
      constructor(...args) {
        super(...args);
        this.addEventListener("message", ({ data }) => {
          if (active && data?.type === "results")
            metrics.resultMessages.push({
              records: data.icons?.length || 0,
              offset: data.offset ?? null,
              deleteCount: data.deleteCount ?? null,
              total: data.total,
            });
        });
      }
    };
    new PerformanceObserver((list) => {
      if (active)
        metrics.longTasks.push(...list.getEntries().map((entry) => entry.duration));
    }).observe({ type: "longtask" });
    const frame = (time) => {
      if (active && lastFrame) metrics.frames.push(time - lastFrame);
      lastFrame = active ? time : 0;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    window.scrollMetrics = {
      begin() {
        metrics = makeMetrics();
        active = true;
        lastFrame = 0;
      },
      end() {
        active = false;
        return metrics;
      },
    };
  });

  await page.goto(new URL("/?set=mdi", values.url).href);
  await page.locator(".icon-card .icon-preview > svg").first().waitFor();
  await page.waitForFunction(
    () => document.querySelector(".index-status")?.textContent.includes("索引就绪"),
    undefined,
    { timeout: 90_000 },
  );
  await page.waitForFunction(
    () => document.querySelector("#icon-results")?.getAttribute("aria-busy") === "false",
  );
  await page.waitForTimeout(800);

  await page.evaluate(() => window.scrollMetrics.begin());
  const grid = page.locator("#icon-results");
  const paginationHeights = [];
  for (let step = 0; step < 10; step++) {
    const previousHeight = await grid.evaluate((element) => {
      const height = element.querySelector(".virtual-grid").getBoundingClientRect().height;
      element.scrollTop = element.scrollHeight - element.clientHeight - 120;
      return height;
    });
    await page.waitForFunction(
      (height) => {
        const element = document.querySelector("#icon-results");
        const spacer = element?.querySelector(".virtual-grid");
        return spacer && spacer.getBoundingClientRect().height > height &&
          element.getAttribute("aria-busy") === "false";
      },
      previousHeight,
      { timeout: 30_000 },
    );
    paginationHeights.push(await grid.locator(".virtual-grid").evaluate((element) => element.getBoundingClientRect().height));
  }
  await page.waitForTimeout(400);
  const pagination = await page.evaluate(() => window.scrollMetrics.end());

  await grid.evaluate((element) => { element.scrollTop = 4800; });
  await page.waitForTimeout(400);
  await page.evaluate(() => window.scrollMetrics.begin());
  const scroll = await page.evaluate(async () => {
    const element = document.querySelector("#icon-results");
    let maxCards = 0;
    const started = performance.now();
    for (let step = 0; step < 80; step++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      element.scrollTop += step < 40 ? 116 : -116;
      maxCards = Math.max(maxCards, element.querySelectorAll(".icon-card").length);
    }
    await new Promise((resolve) => requestAnimationFrame(resolve));
    return { duration: performance.now() - started, maxCards };
  });
  await page.waitForTimeout(200);
  const scrolling = await page.evaluate(() => window.scrollMetrics.end());

  const report = {
    label: values.label,
    viewport: { width: 1440, height: 1000 },
    collection: "mdi",
    paginationSteps: 10,
    scrollFrames: 80,
    paginationHeights,
    pagination: summarize(pagination),
    scrolling: { ...scroll, ...summarize(scrolling) },
    errors,
  };
  const reportPath = resolve(values.output);
  await mkdir(dirname(reportPath), { recursive: true });
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify({ reportPath, ...report }, null, 2));
} finally {
  await browser.close();
}
