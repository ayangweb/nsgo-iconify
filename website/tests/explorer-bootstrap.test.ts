import { brotliCompressSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import staticManifest from "../public/data/manifest.json";
import { createExplorerBootstrap } from "../src/lib/explorer-bootstrap";
import type { Manifest } from "../src/lib/types";

const manifest = staticManifest as Manifest;
const fixtureAssets = vi.hoisted(() => new Map<string, Buffer>());

vi.mock("node:fs/promises", async (importOriginal) => {
  const original = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...original,
    readFile: (file: string, ...args: unknown[]) => {
      const fixture = [...fixtureAssets].find(([suffix]) => file.endsWith(suffix));
      return fixture
        ? Promise.resolve(fixture[1])
        : Reflect.apply(original.readFile, original, [file, ...args]);
    },
  };
});

describe("server-rendered icon bootstrap", () => {
  it("provides real SVGs for the first page without reading the Go packs", async () => {
    const initial = await createExplorerBootstrap(manifest, {});
    expect(initial.icons).toHaveLength(128);
    expect(initial.total).toBe(manifest.totalIcons);
    expect(initial.icons.every((icon) => icon.prefix === "lucide")).toBe(true);
    for (const icon of initial.icons) {
      expect(initial.svgChunks[icon.chunk][icon.id]).toContain("<svg");
    }
    // A complete chunk lets hydration and nearby scrolling reuse the data.
    expect(Object.keys(initial.svgChunks)).toHaveLength(1);
    expect(Object.keys(Object.values(initial.svgChunks)[0])).toHaveLength(256);
  });

  it("uses the requested collection and preserves the first URL parameter", async () => {
    const initial = await createExplorerBootstrap(manifest, { set: ["mdi", "lucide"] });
    expect(initial.prefix).toBe("mdi");
    expect(initial.icons).toHaveLength(128);
    expect(initial.icons.every((icon) => icon.prefix === "mdi")).toBe(true);
    expect(initial.total).toBe(manifest.collections.find((item) => item.prefix === "mdi")!.count);
  });

  it("leaves search and browser favorites to the client while validating URL state", async () => {
    const initial = await createExplorerBootstrap(manifest, {
      q: "x".repeat(200),
      set: "../../private",
      view: "favorites",
      type: "collections",
    });
    expect(initial).toEqual({
      query: "x".repeat(160),
      prefix: "",
      view: "favorites",
      searchType: "collections",
      icons: [],
      total: 0,
      svgChunks: {},
    });
    const favorites = await createExplorerBootstrap(manifest, { view: "favorites" });
    expect(favorites.icons).toEqual([]);
    expect(favorites.svgChunks).toEqual({});
  });

  it("keeps complex SVG packs out of the HTML and RSC bootstrap budget", async () => {
    // Two chunks fit separately but exceed the total budget together. Build
    // their payloads in memory instead of adding large fixture files.
    const prefix = "bootstrap-budget";
    const collection = {
      ...manifest.collections[0],
      prefix,
      index: "/data/json/bootstrap-budget-index.json.br",
      svgChunks: [
        "/data/json/bootstrap-budget-0.json.br",
        "/data/json/bootstrap-budget-1.json.br",
      ],
    };
    fixtureAssets.set(collection.index, brotliCompressSync(JSON.stringify({
      prefix,
      icons: [["one", "One", [], 0], ["two", "Two", [], 1]],
    })));
    for (const [index, name] of ["one", "two"].entries()) {
      fixtureAssets.set(collection.svgChunks[index], brotliCompressSync(JSON.stringify({
        [`${prefix}:${name}`]: `<svg><path d="${"M0 0 ".repeat(30_000)}"/></svg>`,
      })));
    }
    const initial = await createExplorerBootstrap({
      ...manifest,
      collections: [collection],
    }, { set: prefix });
    expect(initial.prefix).toBe(prefix);
    expect(initial.icons).toEqual([]);
    expect(initial.svgChunks).toEqual({});
  });
});
