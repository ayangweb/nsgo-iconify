/** Opt in after pnpm data: ICONIFY_BENCHMARK=1 pnpm exec vitest run tests/search-benchmark.test.ts */
import fs from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { brotliDecompressSync } from "node:zlib";
import { expect, it } from "vitest";
import {
  IconSearchIndex,
  POPULAR_COLLECTIONS,
  type SearchRequest,
} from "../src/lib/search";
import type { Manifest, SearchShard } from "../src/lib/types";

it.skipIf(process.env.ICONIFY_BENCHMARK !== "1")(
  "benchmarks the complete generated repository index",
  async () => {
    const manifest: Manifest = JSON.parse(
      await fs.readFile(
        new URL("../public/data/manifest.json", import.meta.url),
        "utf8",
      ),
    );
    const ordered = [...manifest.collections].sort((a, b) => {
      const left = POPULAR_COLLECTIONS.indexOf(a.prefix);
      const right = POPULAR_COLLECTIONS.indexOf(b.prefix);
      return (
        (left < 0 ? 999 : left) - (right < 0 ? 999 : right) ||
        a.prefix.localeCompare(b.prefix)
      );
    });
    const started = performance.now();
    const index = new IconSearchIndex(manifest);
    let firstReady: number | undefined;
    for (const collection of ordered) {
      const encoded = await fs.readFile(
        new URL(`../public${collection.index}`, import.meta.url),
      );
      const shard: SearchShard = JSON.parse(
        brotliDecompressSync(encoded).toString("utf8"),
      );
      index.add(shard.prefix, shard.icons);
      if (firstReady === undefined) firstReady = performance.now() - started;
    }
    const initialized = performance.now() - started;
    const cases: [string, Partial<SearchRequest>][] = [
      ["", {}],
      ["search", {}],
      ["serach", {}],
      ["用户设置", {}],
      ["lucide:search", {}],
      ["箭头", { prefix: "lucide" }],
      [
        "",
        { favoritesOnly: true, favorites: ["lucide:search", "tabler:home"] },
      ],
      ["a", {}],
      ["s", {}],
      ["图标", {}],
      ["x".repeat(160), {}],
      ["", { favoritesOnly: true, favorites: [] }],
    ];
    const queries = [];
    for (const [query, extra] of cases) {
      const start = performance.now();
      const result = index.search({
        query,
        prefix: "",
        favoritesOnly: false,
        favorites: [],
        limit: 600,
        ...extra,
      });
      queries.push({
        query: query || "(browse)",
        ...extra,
        milliseconds: +(performance.now() - start).toFixed(1),
        total: result.total,
        transferred: result.icons.length,
        heapMiB: +(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(1),
      });
    }
    const report = {
      icons: index.size,
      firstCollectionMs: +firstReady!.toFixed(1),
      initializeMs: +initialized.toFixed(1),
      heapMiB: +(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(1),
      queries,
    };
    await fs.mkdir(new URL("../test-results/", import.meta.url), {
      recursive: true,
    });
    await fs.writeFile(
      new URL("../test-results/search-benchmark.json", import.meta.url),
      `${JSON.stringify(report, null, 2)}\n`,
    );
    console.log(JSON.stringify(report, null, 2));
    expect(index.size).toBe(manifest.totalIcons);
  },
  120_000,
);
