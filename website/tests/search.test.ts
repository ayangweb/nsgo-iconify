import { describe, expect, it } from "vitest";
import {
  highlightParts,
  IconSearchIndex,
  typoDistance,
} from "../src/lib/search";
import { parseFavorites } from "../src/hooks/use-favorites";
import type { Collection, IconTuple, Manifest } from "../src/lib/types";

const collection = (prefix: string, name: string): Collection => ({
  prefix,
  name,
  count: 7,
  category: "UI",
  packageName: prefix,
  palette: false,
  subset: false,
  samples: ["search"],
  index: `/data/${prefix}.json`,
  svgChunks: [`/data/${prefix}-svg.json`],
  license: { title: "MIT" },
  author: { name: "Contributors" },
  licenseText: "/license",
  attribution: "/attribution",
  source: {
    repository: "https://github.com/iconify/icon-sets",
    commit: "abc",
    sourceUrl: "/source",
    sha256: "abc",
  },
});
const manifest: Manifest = {
  version: "test",
  totalIcons: 14,
  collections: [
    collection("tabler", "Tabler Icons"),
    collection("lucide", "Lucide"),
  ],
  searchShards: ["/data/tabler.json", "/data/lucide.json"],
  concepts: [
    {
      label: "搜索",
      keywords: "查找 查询 放大镜",
      english: ["search", "find", "magnify"],
    },
    {
      label: "用户",
      keywords: "人物 账号 账户",
      english: ["user", "person", "account"],
    },
    {
      label: "设置",
      keywords: "齿轮 配置 选项",
      english: ["settings", "cog", "preferences"],
    },
    { label: "主页", keywords: "首页 房子 家庭", english: ["home", "house"] },
  ],
};
const icons: IconTuple[] = [
  ["arrow-right", "ArrowRight", [], 0],
  ["house", "House", [3], 0],
  ["search", "Search", [0], 0],
  ["search-check", "SearchCheck", [0], 0],
  ["settings", "Settings", [2], 0],
  ["user-round", "UserRound", [1], 0],
  ["user-settings", "UserSettings", [1, 2], 0],
];

function createIndex() {
  const index = new IconSearchIndex(manifest);
  // Finish in the opposite order to verify that network timing does not set browse order.
  index.add("tabler", icons);
  index.add("lucide", icons);
  return index;
}
const request = (query = "", extra = {}) => ({
  query,
  prefix: "",
  favoritesOnly: false,
  favorites: [],
  limit: 100,
  ...extra,
});

describe("compact icon search", () => {
  it("browses every icon with deterministic popular collection priority and pagination", () => {
    const result = createIndex().search(request("", { limit: 3 }));
    expect(result.total).toBe(14);
    expect(result.icons).toHaveLength(3);
    expect(result.icons[0].id).toBe("lucide:arrow-right");
  });

  it("returns only the requested page while retaining exact counts and ranking", () => {
    const index = createIndex();
    for (const query of ["", "search", "用户", "lucide"]) {
      const all = index.search(request(query));
      for (let offset = 0; offset < all.total + 2; offset += 2) {
        const page = index.search(request(query, { offset, limit: 2 }));
        expect(page.total).toBe(all.total);
        expect(page.icons).toEqual(all.icons.slice(offset, offset + 2));
      }
    }
  });

  it("invalidates cached rankings when a shard or active favorite filter changes", () => {
    const index = new IconSearchIndex(manifest);
    index.add("tabler", icons);
    expect(index.search(request("search", { limit: 1 })).icons[0].prefix).toBe("tabler");
    index.add("lucide", icons);
    expect(index.search(request("search", { limit: 1 })).icons[0].prefix).toBe("lucide");
    const favoriteRequest = request("", {
      favoritesOnly: true,
      favorites: ["lucide:search"],
    });
    expect(index.search(favoriteRequest).icons[0].name).toBe("search");
    expect(index.search({ ...favoriteRequest, favorites: ["lucide:house"] }).icons[0].name).toBe("house");
  });

  it("finds names, Go identifiers, incomplete names and transposed typos", () => {
    const index = createIndex();
    expect(index.search(request("Search")).icons[0].name).toBe("search");
    expect(index.search(request("ArrowRight")).icons[0].name).toBe(
      "arrow-right",
    );
    expect(index.search(request("sear")).icons[0].name).toBe("search");
    expect(index.search(request("serach")).icons[0].name).toBe("search");
    expect(index.search(request("settngs")).icons[0].name).toBe("settings");
  });

  it("keeps single Latin letters within name prefixes instead of broad semantic and collection substrings", () => {
    const index = createIndex();
    const result = index.search(request("s"));
    expect(result.total).toBe(6);
    expect(result.icons.every((icon) => icon.name.startsWith("s"))).toBe(true);
    expect(index.search(request("a")).icons.map((icon) => icon.name)).toEqual([
      "arrow-right",
      "arrow-right",
    ]);
    // Multi-letter names and Chinese semantic aliases retain their previous behavior.
    expect(
      index
        .search(request("person"))
        .icons.some((icon) => icon.name === "user-round"),
    ).toBe(true);
    expect(index.search(request("房子")).total).toBe(2);
  });

  it("combines prefix/name queries and explicit collection filters", () => {
    const index = createIndex();
    expect(
      index
        .search(request("lucide:search"))
        .icons.every((icon) => icon.prefix === "lucide"),
    ).toBe(true);
    expect(
      index
        .search(request("Lucide search"))
        .icons.every((icon) => icon.prefix === "lucide"),
    ).toBe(true);
    expect(
      index
        .search(request("search", { prefix: "tabler" }))
        .icons.every((icon) => icon.prefix === "tabler"),
    ).toBe(true);
    expect(index.search(request("Tabler Icons 搜索")).total).toBeGreaterThan(0);
  });

  it("uses curated Chinese synonyms and intersects compound semantic groups", () => {
    const index = createIndex();
    expect(index.search(request("放大镜")).icons[0].name).toBe("search");
    expect(
      index.search(request("房子")).icons.map((icon) => icon.name),
    ).toEqual(["house", "house"]);
    expect(
      index.search(request("用户设置")).icons.map((icon) => icon.name),
    ).toEqual(["user-settings", "user-settings"]);
    expect(
      index.search(request("用户 settings")).icons.map((icon) => icon.name),
    ).toEqual(["user-settings", "user-settings"]);
  });

  it("combines persistent favorite IDs, collection and semantic queries", () => {
    const index = createIndex();
    const result = index.search(
      request("用户", {
        prefix: "lucide",
        favoritesOnly: true,
        favorites: ["lucide:user-settings", "tabler:user-round"],
      }),
    );
    expect(result.icons.map((icon) => icon.id)).toEqual([
      "lucide:user-settings",
    ]);
    expect(
      index.search(request("", { favoritesOnly: true, favorites: [] })).total,
    ).toBe(0);
  });

  it("recognizes full collection names and hyphenated prefixes before icon terms", () => {
    const lab = collection("lucide-lab", "Lucide Lab");
    const index = new IconSearchIndex({
      ...manifest,
      collections: [...manifest.collections, lab],
    });
    index.add("lucide", icons);
    index.add(lab.prefix, icons);
    for (const query of ["Lucide Lab", "lucide-lab", "  Lucide   Lab  "]) {
      expect(index.search(request(query)).total).toBe(icons.length);
      expect(
        index.search(request(query)).icons.every((icon) => icon.prefix === lab.prefix),
      ).toBe(true);
      expect(index.search(request(query, { prefix: lab.prefix })).total).toBe(
        icons.length,
      );
    }
    const combined = index.search(request("lucide-lab 搜索"));
    expect(combined.total).toBeGreaterThan(0);
    expect(combined.icons.every((icon) => icon.prefix === lab.prefix)).toBe(true);
  });

  it("returns exact counts with limited transfer and handles zero results", () => {
    const index = createIndex();
    expect(index.search(request("search", { limit: 1 })).icons).toHaveLength(1);
    expect(index.search(request("search", { limit: 1 })).total).toBeGreaterThan(
      1,
    );
    expect(index.search(request("这是不存在的图标"))).toEqual({
      icons: [],
      total: 0,
    });
    expect(index.search(request("", { prefix: "missing" }))).toEqual({
      icons: [],
      total: 0,
    });
  });

  it("does not double-register repeated shards", () => {
    const index = createIndex();
    index.add("lucide", icons);
    expect(index.size).toBe(14);
  });
});

describe("search utilities and favorites persistence", () => {
  it("bounds edit distance and counts transpositions", () => {
    expect(typoDistance("serach", "search")).toBe(1);
    expect(typoDistance("settings", "settngs")).toBe(1);
    expect(typoDistance("home", "airplane")).toBeGreaterThan(2);
  });

  it("highlights literal English and Chinese text safely", () => {
    expect(highlightParts("search-check", "search")).toEqual([
      { text: "search", match: true },
      { text: "-check", match: false },
    ]);
    expect(highlightParts("搜索 · 用户", "用户")).toContainEqual({
      text: "用户",
      match: true,
    });
    expect(() => highlightParts("test", "[.*+")).not.toThrow();
  });

  it("hydrates stable unique IDs, ignores invalid records and detects corrupted storage", () => {
    expect([
      ...parseFavorites(
        '["lucide:search","lucide:search",null,"bad","tabler:home"]',
      ),
    ]).toEqual(["lucide:search", "tabler:home"]);
    expect(parseFavorites(null).size).toBe(0);
    expect(() => parseFavorites("{bad")).toThrow();
    expect(() => parseFavorites("{}")).toThrow();
  });
});
