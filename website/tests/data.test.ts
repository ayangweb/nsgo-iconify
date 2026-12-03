import { describe, expect, it } from "vitest";
import { readFile, mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { brotliDecompressSync } from "node:zlib";
import {
  conceptIds,
  parseAccessor,
  validateSvg,
  exportData,
} from "../scripts/export-data.mjs";
import concepts from "../scripts/semantic-concepts.json";

describe("repository data export", () => {
  it("ships the full catalog as Brotli static resources", async () => {
    const manifest = JSON.parse(
      await readFile(new URL("../public/data/manifest.json", import.meta.url), "utf8"),
    );
    expect(manifest.collections).toHaveLength(259);
    expect(manifest.totalIcons).toBe(
      manifest.collections.reduce(
        (total: number, collection: { count: number }) => total + collection.count,
        0,
      ),
    );

    const collection = manifest.collections.find(
      (entry: { prefix: string }) => entry.prefix === "lucide",
    );
    const readAsset = async (url: string) =>
      brotliDecompressSync(
        await readFile(new URL(`../public${url}`, import.meta.url)),
      ).toString("utf8");
    const shard = JSON.parse(await readAsset(collection.index));
    const search = shard.icons.find((tuple: [string]) => tuple[0] === "search");
    expect(search).toBeDefined();
    const chunk = JSON.parse(
      await readAsset(collection.svgChunks[search[3]]),
    );
    expect(chunk["lucide:search"]).toContain("<svg");
  });

  it("reads the exact generated Go accessor and embedded SVG", async () => {
    const source = await readFile(
      new URL("../../icons/lucide/search.go", import.meta.url),
      "utf8",
    );
    const result = parseAccessor(source, "search");
    expect(result.id).toBe("lucide:search");
    expect(result.accessor).toBe("Search");
    expect(result.packageName).toBe("lucide");
    expect(result.svg).toContain('viewBox="0 0 24 24"');
    expect(result.svg).toContain("<circle");
  });

  it("matches concepts at word boundaries without matching unrelated substrings", () => {
    const search = concepts.findIndex((concept) => concept.label === "搜索");
    const car = concepts.findIndex((concept) => concept.label === "汽车");
    expect(conceptIds("search-check", concepts)).toContain(search);
    expect(conceptIds("car-front", concepts)).toContain(car);
    expect(conceptIds("card", concepts)).not.toContain(car);
  });

  it("preserves safe paint, paths, dimensions, and internal references exactly", () => {
    const svg =
      '<svg viewBox="-1 -2 30 40"><defs><path id="shape" d="M0 0"/></defs><use href="#shape" transform="rotate(90)" fill="url(#paint)"/></svg>';
    expect(validateSvg(svg)).toBe(svg);
  });

  it.each([
    "<svg><script>alert(1)</script></svg>",
    '<svg onload="alert(1)"></svg>',
    "<svg><foreignObject><p>HTML</p></foreignObject></svg>",
    '<svg><use href="https://example.com/icon.svg#x"/></svg>',
    '<svg><image href="&#106;avascript:alert(1)"/></svg>',
    '<svg><path style="fill:url(https://example.com/paint)"/></svg>',
    String.raw`<svg><style>path { fill:u\72l(https://example.com/paint) }</style></svg>`,
    String.raw`<svg><style>@im\70ort \"https://example.com/style\";</style></svg>`,
    '<svg><animate attributeName="href" values="https://example.com"/></svg>',
    '<svg><style>@import "https://example.com/style";</style></svg>',
  ])("rejects active or remote SVG content: %s", (svg) => {
    expect(() => validateSvg(svg)).toThrow();
  });

  it("exports deterministic hashed chunks, metadata, and the real source geometry", async () => {
    const temporary = await mkdtemp(path.join(os.tmpdir(), "iconify-data-"));
    try {
      const repository = path.join(temporary, "repository");
      const pack = path.join(repository, "icons/lucide");
      const output = path.join(temporary, "data");
      await mkdir(pack, { recursive: true });
      await mkdir(path.join(repository, "data"));
      const source = await readFile(
        new URL("../../icons/lucide/search.go", import.meta.url),
        "utf8",
      );
      await writeFile(path.join(pack, "search.go"), source);
      await writeFile(path.join(pack, "LICENSE"), "fixture license");
      await writeFile(path.join(pack, "LICENSE-TERMS"), "additional terms");
      await writeFile(path.join(pack, "ATTRIBUTION.md"), "fixture attribution");
      await writeFile(
        path.join(repository, "data/collections.json"),
        JSON.stringify({ lucide: { samples: ["search"], category: "UI" } }),
      );
      await writeFile(
        path.join(pack, "upstream.json"),
        JSON.stringify({
          prefix: "lucide",
          name: "Lucide",
          generated_files: ["search"],
          generated_icon_count: 1,
          license: { title: "ISC", spdx: "ISC" },
          author: { name: "Lucide Contributors" },
          generation_scope: "subset",
          repository: "https://github.com/iconify/icon-sets",
          commit: "pinned",
          source_url: "https://example.com/lucide.json",
          source_sha256: "fixture",
        }),
      );
      const first = await exportData({ repository, output });
      expect(first.totalIcons).toBe(1);
      expect(first.collections[0].subset).toBe(true);
      expect(first.collections[0].licenseTerms).toMatch(
        /license-terms\.[a-f0-9]+\.txt\.br$/,
      );
      const readAsset = async (url: string) =>
        brotliDecompressSync(
          await readFile(path.join(output, url.replace("/data/", ""))),
        ).toString("utf8");
      const shard = JSON.parse(
        await readAsset(first.searchShards[0]),
      );
      expect(shard.icons[0][0]).toBe("search");
      expect(shard.icons[0][1]).toBe("Search");
      const chunk = JSON.parse(
        await readAsset(first.collections[0].svgChunks[0]),
      );
      expect(chunk["lucide:search"]).toBe(parseAccessor(source, "search").svg);
      const second = await exportData({ repository, output });
      expect(second.version).toBe(first.version);
      expect(second).toEqual(first);
      const addition = {
        prefix: "lucide",
        name: "custom",
        accessor: "Custom",
        conceptIds: [],
      };
      await writeFile(
        path.join(output, "manifest.json"),
        JSON.stringify({ ...second, addedIcons: [addition] }),
      );
      const refreshed = await exportData({ repository, output });
      expect(refreshed.addedIcons).toEqual([addition]);
      expect(refreshed.version).not.toBe(second.version);
      expect(await readFile(path.join(pack, "search.go"), "utf8")).toBe(source);
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  });
});
