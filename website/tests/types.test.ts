import { expect, it } from "vitest";
import { decodeAddedIcon, type Manifest } from "../src/lib/types";

const manifest: Manifest = {
  version: "test",
  totalIcons: 1,
  addedIcons: [
    {
      prefix: "lucide",
      name: "brand-mark",
      accessor: "BrandMark",
      conceptIds: [0],
    },
  ],
  collections: [
    {
      prefix: "lucide",
      name: "Lucide",
      count: 1,
      category: "UI",
      license: { title: "ISC" },
      author: { name: "Lucide Contributors" },
      palette: false,
      subset: false,
      packageName: "lucide",
      samples: [],
      index: "/data/lucide.json",
      svgChunks: ["/data/lucide-svg.json"],
      licenseText: "/data/licenses/lucide.txt",
      attribution: "/data/attributions/lucide.txt",
      source: {
        repository: "https://example.com/lucide",
        commit: "test",
        sourceUrl: "https://example.com/lucide",
        sha256: "test",
      },
    },
  ],
  searchShards: ["/data/lucide.json"],
  concepts: [{ label: "Brand", keywords: "identity", english: ["brand"] }],
};

it("restores a directly added icon from its share-link ID", () => {
  expect(decodeAddedIcon("lucide:brand-mark", manifest)).toEqual({
    id: "lucide:brand-mark",
    prefix: "lucide",
    name: "brand-mark",
    accessor: "BrandMark",
    packageName: "lucide",
    label: "Brand",
    terms: "Brand identity brand",
    chunk: "/icons/lucide/brand-mark.svg",
  });
});

it("ignores malformed or unknown directly added icon IDs", () => {
  expect(decodeAddedIcon("brand-mark", manifest)).toBeUndefined();
  expect(decodeAddedIcon("unknown:brand-mark", manifest)).toBeUndefined();
  expect(decodeAddedIcon("lucide:missing", manifest)).toBeUndefined();
});
