import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { parseAccessor } from "../scripts/export-data.mjs";

const FAVORITES_KEY = "nsgo-iconify:favorites:v1";
const searchIcon = (page: Page) =>
  page.getByRole("button", { name: "查看 lucide:search", exact: true });
const cards = (page: Page) => page.locator(".icon-card");
const codePreview = (dialog: Locator) =>
  dialog.getByLabel(/^(GO|TSX|SVG) (代码预览|code preview)$/);
const lucideCollection = (scope: Page | Locator) =>
  scope.locator(".collection-item").filter({ hasText: /^Lucide\s*[\d,]+\s*$/ });

async function openSearch(page: Page) {
  await page.goto("/?set=lucide&q=search");
  await expect(searchIcon(page)).toBeVisible();
  await expect(searchIcon(page).locator("svg")).toBeVisible();
}

async function waitForCompleteIndex(page: Page) {
  await expect(page.locator(".index-status")).not.toContainText("索引加载中", {
    timeout: 90_000,
  });
  await expect(page.locator("#icon-results")).toHaveAttribute("aria-busy", "false");
}

async function enterQuery(page: Page, value: string) {
  await page
    .getByRole("searchbox", { name: "搜索图标和图标集", exact: true })
    .fill(value);
  // URL synchronization follows the input debounce; then wait for the worker reply.
  await expect
    .poll(() => new URL(page.url()).searchParams.get("q"))
    .toBe(value || null);
  await expect(page.locator("#icon-results")).toHaveAttribute("aria-busy", "false");
}

test("category controls and legacy category filters are removed", async ({
  page,
}) => {
  await page.goto("/?set=lucide&q=search&category=Logos");
  await expect(searchIcon(page)).toBeVisible();
  await expect(page.getByRole("combobox", { name: "图标分类" })).toHaveCount(0);
  await expect
    .poll(() => new URL(page.url()).searchParams.get("category"))
    .toBeNull();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("搜索结果");
});

test("pending searches retain real icons across viewport sizes without placeholders", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const NativeWorker = window.Worker;
    let release = () => {};
    Object.assign(window, { releaseSearch: () => release() });
    window.Worker = class extends NativeWorker {
      postMessage(message: { type?: string; query?: string }) {
        if (message.type === "search" && message.query === "lucide:search") {
          // Hold one foreground request while the real server-rendered icons stay visible.
          release = () => super.postMessage(message);
        } else super.postMessage(message);
      }
    };
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  const grid = page.locator("#icon-results");
  await expect(cards(page).first().locator(".icon-preview > svg")).toBeVisible();
  await page.getByRole("searchbox").fill("lucide:search");
  await expect(grid).toHaveAttribute("aria-busy", "true");
  await expect(page.locator(".loading-progress.started")).toBeVisible();

  for (const width of [1440, 820, 580, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() =>
        grid.evaluate((element) => {
          const row = element.querySelector(".virtual-row");
          if (!row) return false;
          // The scroller keeps its gutter as padding, so rows fill its content
          // box and are measured against their own width.
          const expected = Math.max(
            2,
            Math.min(
              16,
              Math.floor((row.getBoundingClientRect().width + 8) / 112),
            ),
          );
          const actual = getComputedStyle(row)
            .gridTemplateColumns.split(" ").length;
          return actual === expected;
        }),
      )
      .toBe(true);
    await expect(cards(page).first().locator(".icon-preview > svg")).toBeVisible();
    await expect(page.locator('[data-slot="skeleton"], .skeleton-grid')).toHaveCount(0);
  }

  await page.evaluate(() => Reflect.get(window, "releaseSearch")());
  await expect(searchIcon(page).locator(".icon-preview > svg")).toBeVisible();
  await expect(grid).toHaveAttribute("aria-busy", "false");
  await expect(page.locator(".loading-progress.started")).toHaveCount(0);
});

test("shared icon links restore details and survive reload", async ({ page }) => {
  await page.goto("/?icon=lucide:search");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "search", exact: true })).toBeVisible();
  await expect(
    dialog.locator('[aria-label="图标预览设置"] .icon-preview svg'),
  ).toBeVisible();
  await expect
    .poll(() => new URL(page.url()).searchParams.get("icon"))
    .toBe("lucide:search");

  await page.reload();
  await expect(
    page.getByRole("dialog").getByRole("heading", { name: "search", exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => new URL(page.url()).searchParams.get("icon"))
    .toBe("lucide:search");
});

test("repository link renders the existing Simple Icons GitHub brand mark", async ({
  page,
}) => {
  const source = await readFile(
    new URL("../../icons/simple-icons/github.go", import.meta.url),
    "utf8",
  );
  const { id, svg } = parseAccessor(source, "github");
  expect(id).toBe("simple-icons:github");
  const path = svg.match(/ d="([^"]+)"/)?.[1];
  expect(path).toBeTruthy();
  await page.goto("/?set=lucide&q=search");
  const repository = page.getByRole("link", { name: "GitHub 仓库", exact: true });
  await expect(repository).toHaveAttribute(
    "href",
    "https://github.com/ayangweb/nsgo-iconify",
  );
  await expect(repository).toHaveAttribute("target", "_blank");
  await expect(repository.locator("svg")).toHaveCount(1);
  await expect(repository.locator("svg")).toHaveAttribute("viewBox", "0 0 24 24");
  await expect(repository.locator("svg path")).toHaveAttribute("d", path!);
  await expect(repository.locator("svg path")).toHaveAttribute(
    "fill",
    "currentColor",
  );
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(repository.locator("svg")).toBeVisible();
    await expect(repository.locator("svg")).toHaveCSS("width", "16px");
    await expect(repository.locator("svg")).toHaveCSS("height", "16px");
  }
});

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
  const firstPreview = cards(page).first().locator(".icon-preview > svg");
  await expect(firstPreview).toBeVisible();
  await expect(firstPreview).toHaveCSS("width", "32px");
  await expect(firstPreview).toHaveCSS("height", "32px");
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

  for (const width of [820, 580, 390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect
      .poll(() =>
        grid.evaluate((element) => {
          const row = element.querySelector(".virtual-row");
          if (!row) return false;
          const expected = Math.max(
            2,
            Math.min(
              16,
              Math.floor((row.getBoundingClientRect().width + 8) / 112),
            ),
          );
          return (
            getComputedStyle(row).gridTemplateColumns.split(" ").length ===
            expected
          );
        }),
      )
      .toBe(true);
  }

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

test("scrollbars keep a small inset while content keeps its gutter", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?set=lucide");
  await expect(cards(page).first().locator(".icon-preview > svg")).toBeVisible();
  await expect(page.locator("#icon-results .virtual-row").first()).toBeVisible();

  const edges = await page.evaluate(() => {
    const measure = (element: Element) => {
      const rect = element.getBoundingClientRect();
      const box = element as HTMLElement;
      const styles = getComputedStyle(element);
      return {
        right: rect.right,
        // The padding box, so the scrollbar and border are excluded.
        contentRight: rect.right - box.offsetWidth + box.clientWidth,
        paddingRight: parseFloat(styles.paddingRight),
        marginRight: parseFloat(styles.marginRight),
      };
    };
    const main = document.querySelector(".main-content")!;
    const sidebar = document.querySelector(".desktop-sidebar")!;
    return {
      main: measure(main),
      sidebar: measure(sidebar),
      grid: measure(document.querySelector("#icon-results")!),
      row: measure(document.querySelector("#icon-results .virtual-row")!),
      list: measure(sidebar.querySelector(".collection-list")!),
      item: measure(sidebar.querySelector(".collection-item")!),
    };
  });

  // Each scroller stops just inside its column, so its scrollbar is never
  // flush with the edge and never pushed inward by an ancestor's padding.
  const gridInset = edges.main.right - edges.grid.right;
  const listInset = edges.sidebar.contentRight - edges.list.right;
  expect(gridInset).toBeCloseTo(edges.grid.marginRight, 0);
  expect(listInset).toBeCloseTo(edges.list.marginRight, 0);
  expect(gridInset).toBeGreaterThan(0);
  expect(gridInset).toBeLessThanOrEqual(8);
  expect(listInset).toBeGreaterThan(0);
  expect(listInset).toBeLessThanOrEqual(8);

  // The gutter only insets content.
  expect(edges.row.right).toBeCloseTo(
    edges.grid.contentRight - edges.grid.paddingRight,
    0,
  );
  expect(edges.item.right).toBeCloseTo(
    edges.list.contentRight - edges.list.paddingRight,
    0,
  );
});

test("English, Chinese, typos and collection names compose", async ({
  page,
}) => {
  await openSearch(page);
  const search = page.getByRole("searchbox", {
    name: "搜索图标和图标集",
    exact: true,
  });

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

  await expect(page.getByRole("searchbox")).toHaveCount(1);
  await expect(page.getByRole("textbox")).toHaveCount(0);
  for (const query of ["Lucide", "Ｌｕｃｉｄｅ", "lucide:search", "lucide 搜索"]) {
    await enterQuery(page, query);
    await expect(cards(page).first()).toBeVisible();
  }
  for (const query of ["Lucide Lab", "lucide-lab"]) {
    await enterQuery(page, query);
    await page.getByRole("tab", { name: "图标集", exact: true }).click();
    const lab = page.getByRole("button", { name: "浏览图标集 Lucide Lab", exact: true });
    await expect(lab).toBeVisible();
    await lab.click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lucide Lab");
    await expect(search).toHaveValue("");
    await expect(cards(page).first()).toBeVisible();
    expect(
      await page.locator('.icon-card [aria-label^="查看 "]').evaluateAll((buttons) =>
        buttons.every((button) => button.getAttribute("aria-label")?.startsWith("查看 lucide-lab:")),
      ),
    ).toBe(true);
  }
  await enterQuery(page, "Tabler Icons");
  await page.getByRole("tab", { name: "图标集", exact: true }).click();
  await page.getByRole("button", { name: "浏览图标集 Tabler Icons", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tabler Icons");
  await expect(cards(page).first()).toBeVisible();
  await expect(page).toHaveURL(/set=tabler/);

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
  await expect(page.getByTestId("result-count")).toHaveText("2");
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
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("搜索结果");
  await expect(searchIcon(page)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "取消收藏 lucide:search", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("button", { name: "取消收藏 lucide:search", exact: true })
    .click();
  await expect(searchIcon(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "收藏 lucide:search", exact: true })).toBeVisible();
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
  await expect(
    dialog.getByRole("tabpanel", { name: "Go", exact: true }),
  ).toBeVisible();
  await expect(codePreview(dialog)).toContainText("iconpack.Search()");
  await expect(codePreview(dialog)).toContainText(
    "github.com/ayangweb/nsgo-iconify/icons/lucide",
  );
  await expect(
    codePreview(dialog).locator('[style*="--shiki-light"]').first(),
  ).toBeVisible();
  const commandBlock = dialog.locator('[data-slot="code-block"]').nth(1);
  await page.mouse.move(0, 0);
  for (const actions of await dialog.locator('[data-slot="code-block-actions"]').all()) {
    await expect(actions).toHaveCSS("opacity", "1");
  }
  await dialog.getByRole("button", { name: "复制完整代码" }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain("core.Icon{");
  await commandBlock.getByRole("button", { name: "复制安装命令", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe("go get github.com/ayangweb/nsgo-iconify/icons/lucide@latest");
  await expect(commandBlock.getByRole("button", { name: "已复制", exact: true }))
    .toHaveAttribute("data-copied", "true");
  await expect(commandBlock.getByRole("button", { name: "复制安装命令", exact: true }))
    .toBeVisible();
  await expect(commandBlock.locator('[style*="--shiki-light"]').first()).toBeVisible();

  await dialog.getByRole("tab", { name: "Go", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    dialog.getByRole("tab", { name: "TSX", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(
    dialog.getByRole("tabpanel", { name: "TSX", exact: true }),
  ).toBeVisible();
  await expect(codePreview(dialog)).toContainText(
    'import { Image } from "nsgo"',
  );
  await expect(codePreview(dialog)).toContainText(
    "./assets/icons/lucide/search.svg",
  );
  await expect(dialog).toContainText(
    "go run ./cmd/iconiforge generate -set lucide -icons search -svg-assets",
  );
  await dialog.getByRole("button", { name: "复制完整代码" }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain("<Image");
  const commandCopy = commandBlock.getByRole("button", { name: "复制安装命令", exact: true });
  await expect(commandCopy).not.toHaveAttribute("data-copied", "true");
  await commandCopy.click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe("go run ./cmd/iconiforge generate -set lucide -icons search -svg-assets -out ../my-app/src/assets/icons");

  await dialog.getByRole("tab", { name: "SVG", exact: true }).click();
  await expect(
    dialog.getByRole("tabpanel", { name: "SVG", exact: true }),
  ).toBeVisible();
  await expect(codePreview(dialog)).toContainText("<svg");
  await dialog.getByRole("button", { name: "复制完整代码" }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain("<svg");
  const copiedSvg = await page.evaluate(() => navigator.clipboard.readText());
  expect(copiedSvg).toContain("<svg");
  expect(copiedSvg).toContain('viewBox="0 0 24 24"');
  const downloadPromise = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "下载 SVG", exact: true }).click();
  expect((await downloadPromise).suggestedFilename()).toBe("lucide-search.svg");

  await dialog.getByRole("slider", { name: "预览尺寸" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(dialog).toContainText("68px");
  const colors = dialog.getByRole("radiogroup", {
    name: "图标颜色",
    exact: true,
  });
  await colors.getByRole("radio", { name: "默认颜色", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  const green = colors.getByRole("radio", { name: "颜色 #167c55", exact: true });
  await expect(green).toBeFocused();
  await page.keyboard.press("Space");
  await expect(green).toHaveAttribute("aria-checked", "true");
  await expect(dialog.locator(".icon-preview")).toHaveCSS(
    "color",
    "rgb(22, 124, 85)",
  );
  await dialog
    .getByRole("tabpanel", { name: "SVG", exact: true })
    .getByRole("button")
    .click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe(copiedSvg);
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(searchIcon(page)).toBeFocused();

  await enterQuery(page, "heart");
  const heart = page.getByRole("button", {
    name: "查看 lucide:heart",
    exact: true,
  });
  await heart.click();
  await expect(
    dialog.getByRole("heading", { name: "heart", exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("tab", { name: "SVG", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  const heartCopy = dialog.getByRole("button", {
    name: "复制完整代码",
    exact: true,
  });
  await expect(heartCopy).not.toHaveAttribute("data-copied", "true");
  await heartCopy.click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .not.toBe(copiedSvg);
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain("<svg");
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(heart).toBeFocused();
});

test("grid quick copy uses the selected format without opening details", async ({
  page,
}) => {
  await openSearch(page);
  await page
    .locator(".format-switch")
    .getByRole("radio", { name: "SVG", exact: true })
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

test("failed detail copies report an error and keep the copy action available", async ({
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
  await searchIcon(page).click();
  const dialog = page.getByRole("dialog");
  for (const [index, label] of ["复制完整代码", "复制安装命令"].entries()) {
    const copy = dialog.getByRole("button", { name: label, exact: true });
    await copy.click();
    await expect(
      page.getByText("无法访问剪贴板，请选中代码手动复制。", { exact: true }),
    ).toHaveCount(index + 1);
    await expect(copy).toBeEnabled();
    await expect(copy).not.toHaveAttribute("data-copied", "true");
  }
  await expect(dialog.getByText("已复制", { exact: true })).toHaveCount(0);
  await expect(codePreview(dialog)).toContainText("iconpack.Search()");
});

test("format choices and tooltips work with the keyboard", async ({
  page,
}) => {
  await openSearch(page);
  const format = page.getByRole("radiogroup", {
    name: "默认复制格式",
    exact: true,
  });
  await format.getByRole("radio", { name: "Go", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  const tsx = format.getByRole("radio", { name: "TSX", exact: true });
  await expect(tsx).toBeFocused();
  await page.keyboard.press("Space");
  await expect(tsx).toHaveAttribute("aria-checked", "true");
  await expect(
    format.getByRole("radio", { name: "Go", exact: true }),
  ).toHaveAttribute("aria-checked", "false");
  await page.keyboard.press("Space");
  await expect(tsx).toHaveAttribute("aria-checked", "true");

  await page.getByRole("link", { name: "GitHub 仓库", exact: true }).focus();
  const tooltip = page.getByRole("tooltip");
  await expect(tooltip).toHaveText("GitHub 仓库");
  await page.keyboard.press("Escape");
  await expect(tooltip).not.toBeVisible();
});

test("single collection browsing omits labels and global search shows their origin", async ({ page }) => {
  await page.goto("/?set=lucide");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lucide");
  await expect(cards(page).first()).toBeVisible();
  await expect(cards(page).first().getByText("lucide", { exact: true })).toHaveCount(0);
  await enterQuery(page, "lucide:search");
  const searchCard = cards(page).filter({ has: searchIcon(page) });
  await expect(searchCard.getByText("lucide", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "清空搜索", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lucide");
  await expect(cards(page).first().getByText("lucide", { exact: true })).toHaveCount(0);
});

test("language switching updates the workspace and survives reload", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("全部图标");
  await page.getByRole("button", { name: "界面语言", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "English", exact: true }).click();
  const englishSearch = page.getByRole("searchbox", {
    name: "Search icons and collections",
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
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Search results");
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
  await expect(codePreview(dialog)).toContainText("iconpack.Search()");
  await dialog
    .getByRole("button", { name: "Close details", exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  await page.getByRole("button", { name: "Language", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "简体中文", exact: true }).click();
  await expect(
    page.getByRole("searchbox", { name: "搜索图标和图标集", exact: true }),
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

test("pointer settings selections leave no tooltip or focus ring", async ({ page }) => {
  await page.goto("/?set=lucide&q=search");
  await expect(searchIcon(page)).toBeVisible();

  for (const choice of [
    { label: "主题", option: "深色", nextLabel: "主题" },
    { label: "主题", option: "浅色", nextLabel: "主题" },
    { label: "界面语言", option: "English", nextLabel: "Language" },
    { label: "Language", option: "简体中文", nextLabel: "界面语言" },
  ]) {
    const trigger = page.getByRole("button", { name: choice.label, exact: true });
    await trigger.hover();
    await expect(page.getByRole("tooltip")).toBeVisible();
    await trigger.click();
    await page.getByRole("menuitemradio", { name: choice.option, exact: true }).click();
    await expect(page.getByRole("menu")).toHaveCount(0);
    const nextTrigger = page.getByRole("button", { name: choice.nextLabel, exact: true });
    await expect(nextTrigger).not.toBeFocused();
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    expect(await nextTrigger.evaluate((element) => element.matches(":focus-visible"))).toBe(false);
    await expect(nextTrigger).toHaveCSS("border-color", "rgba(0, 0, 0, 0)");
    await expect(nextTrigger).toHaveCSS("box-shadow", "none");
    await nextTrigger.hover();
    await expect(page.getByRole("tooltip")).toBeVisible();
    await page.mouse.move(0, 120);
    await expect(page.getByRole("tooltip")).toHaveCount(0);
  }
});

test("keyboard search and a persistent dark theme work", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(cards(page).first()).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(
    page.getByRole("searchbox", { name: "搜索图标和图标集", exact: true }),
  ).toBeFocused();
  await page.keyboard.type("lucide:search");
  await expect(searchIcon(page)).toBeVisible();
  await expect(page).toHaveURL(/q=lucide%3Asearch/);
  const searchGroup = page.locator(".primary-search");
  const lightBackground = await searchGroup.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );
  await page.getByRole("button", { name: "主题", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "深色", exact: true }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(searchGroup).not.toHaveCSS("background-color", lightBackground);
  const darkBackground = await searchGroup.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(searchGroup).toHaveCSS("background-color", darkBackground);
  await expect(searchIcon(page)).toBeVisible();
});

test("theme choices follow the system live and preserve explicit choices", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.goto("/?set=lucide&q=search");
  await expect(searchIcon(page)).toBeVisible();
  const theme = page.getByRole("button", { name: "主题", exact: true });
  await expect(theme.locator("svg:visible")).toHaveClass(/lucide-monitor/);
  await expect(theme).toHaveText("");
  await expect(page.locator("html")).toHaveClass(/light/);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveClass(/dark/);
  await theme.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitemradio")).toHaveCount(3);
  await expect(
    page.getByRole("menuitemradio", { name: "跟随系统", exact: true }),
  ).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Home");
  await expect(
    page.getByRole("menuitemradio", { name: "浅色", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(theme).toBeFocused();
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await expect(page.locator("html")).toHaveClass(/light/);
  await page.emulateMedia({ colorScheme: "light" });
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveClass(/light/);
  await theme.click();
  await page.getByRole("menuitemradio", { name: "深色", exact: true }).click();
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).toHaveClass(/dark/);
  await theme.click();
  await page.getByRole("menuitemradio", { name: "跟随系统", exact: true }).click();
  await expect(page.locator("html")).toHaveClass(/light/);
  await page.reload();
  await expect(theme.locator("svg:visible")).toHaveClass(/lucide-monitor/);
  await expect(theme).toHaveText("");
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("nsgo-iconify:theme")))
    .toBe("system");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(
    page.getByRole("button", { name: "界面语言", exact: true }),
  ).toHaveText("");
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
  const closeMenu = drawer.getByRole("button", {
    name: "关闭菜单",
    exact: true,
  });
  await firstNavigation.focus();
  await page.keyboard.press("Shift+Tab");
  await expect(closeMenu).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(firstNavigation).toBeFocused();
  await expect(drawer.getByRole("textbox")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(drawer).not.toBeVisible();
  await expect(collectionMenu).toBeFocused();
  await enterQuery(page, "Lucide");
  await collectionMenu.click();
  await expect(lucideCollection(drawer)).toBeVisible();
  expect(await drawer.locator(".collection-item").count()).toBeGreaterThan(1);
  await lucideCollection(drawer).click();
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
  await expect(codePreview(dialog)).toContainText("<Image");
  expect(
    await dialog.evaluate(
      (element) => element.scrollWidth <= element.clientWidth + 1,
    ),
  ).toBe(true);
  const command = dialog.getByLabel("在本仓库根目录生成 SVG 资源", { exact: true });
  await command.scrollIntoViewIfNeeded();
  expect(await command.evaluate((element) => {
    element.scrollLeft = element.scrollWidth;
    return element.scrollLeft;
  })).toBeGreaterThan(0);
  const commandCopy = dialog.getByRole("button", { name: "复制安装命令", exact: true });
  await expect(commandCopy).toBeInViewport();
  await commandCopy.click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe("go run ./cmd/iconiforge generate -set lucide -icons search -svg-assets -out ../my-app/src/assets/icons");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await dialog.getByRole("button", { name: "关闭详情" }).click();
  await expect(dialog).not.toBeVisible();
});

test("failed lazy previews expose a working retry action", async ({
  page,
}) => {
  let failPreviews = true;
  await page.route("**/data/json/*-svg-*.json.br", async (route) => {
    if (failPreviews)
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: "{}",
      });
    else await route.continue();
  });
  await page.goto("/?set=lucide&q=search");
  await expect(page.locator('.inline-notice[role="alert"]')).toContainText(
    "部分图标预览加载失败",
  );
  await expect(searchIcon(page)).toHaveCount(0);
  await expect(page.locator('[data-slot="skeleton"], .skeleton-grid')).toHaveCount(0);
  await expect(page.locator(".loading-progress.started")).toHaveCount(0);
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
  // Wait for the real visible previews rather than background index requests.
  await expect.poll(() => page.locator("#icon-results").evaluate((element) => {
    const viewport = element.getBoundingClientRect();
    const visible = [...element.querySelectorAll(".icon-card")].filter((card) => {
      const bounds = card.getBoundingClientRect();
      return bounds.bottom > viewport.top && bounds.top < viewport.bottom;
    });
    return visible.length > 0 && visible.every((card) => card.querySelector(".icon-preview > svg"));
  })).toBe(true);
  await expect(page.locator("nextjs-portal")).toHaveCount(0);
  const desktop = testInfo.outputPath("desktop.png");
  await page.screenshot({ path: desktop, fullPage: true });
  await testInfo.attach("desktop", { path: desktop, contentType: "image/png" });

  await page.getByRole("button", { name: "主题", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "深色", exact: true }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  const dark = testInfo.outputPath("dark.png");
  await page.screenshot({ path: dark, fullPage: true });
  await testInfo.attach("dark", { path: dark, contentType: "image/png" });

  await page.getByRole("button", { name: "主题", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "浅色", exact: true }).click();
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
