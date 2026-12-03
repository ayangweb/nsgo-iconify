import { afterEach, expect, it, vi } from "vitest";
import type { Collection, IconRecord, IconTuple, Manifest } from "../src/lib/types";

type ResultsMessage = {
  type: string;
  requestId: number;
  offset: number;
  deleteCount: number;
  icons: IconRecord[];
  total: number;
  pending: boolean;
  page: boolean;
};

const collection = (prefix: string, count: number): Collection => ({
  prefix,
  name: prefix,
  count,
  category: "UI",
  packageName: prefix,
  palette: false,
  subset: false,
  samples: [],
  index: `/data/${prefix}.json`,
  svgChunks: [`/data/${prefix}-svg.json`],
  license: { title: "MIT" },
  author: { name: "Contributors" },
  licenseText: "/license",
  attribution: "/attribution",
  source: { repository: "/source", commit: "test", sourceUrl: "/source", sha256: "test" },
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

it("pages with bounded transfers, coalesces shard progress and ignores superseded page requests", async () => {
  vi.useFakeTimers();
  const messages: ResultsMessage[] = [];
  const worker = {
    postMessage: (message: ResultsMessage) => messages.push(message),
    onmessage: null as ((event: { data: unknown }) => void) | null,
  };
  const responses = new Map<string, (response: Response) => void>();
  vi.stubGlobal("self", worker);
  vi.stubGlobal("fetch", vi.fn((url: string) => new Promise<Response>((resolve) => responses.set(url, resolve))));
  await import("../src/workers/search.worker");
  const manifest: Manifest = {
    version: "test",
    totalIcons: 1801,
    collections: [collection("lucide", 1800), collection("tabler", 1)],
    searchShards: ["/data/lucide.json", "/data/tabler.json"],
    concepts: [],
  };
  const send = (data: unknown) => worker.onmessage!({ data });
  const results = () => messages.filter((message) => message.type === "results");
  send({ type: "init", manifest });
  send({ type: "search", requestId: 1, query: "", prefix: "", favoritesOnly: false, favorites: [], limit: 600 });
  const icons: IconTuple[] = Array.from({ length: 1800 }, (_, index) => [`icon-${String(index).padStart(4, "0")}`, `Icon${index}`, [], 0]);
  responses.get("/data/lucide.json")!(new Response(JSON.stringify({ prefix: "lucide", icons })));
  await vi.advanceTimersByTimeAsync(220);
  expect(results().at(-1)?.icons).toHaveLength(600);
  send({ type: "page", requestId: 1, offset: 600, limit: 600 });
  expect(results().at(-1)).toMatchObject({ offset: 600, deleteCount: 0, page: true });
  expect(results().at(-1)?.icons).toHaveLength(600);
  send({ type: "page", requestId: 1, offset: 1200, limit: 600 });
  expect(results().at(-1)).toMatchObject({ offset: 1200, deleteCount: 0 });
  expect(results().at(-1)?.icons).toHaveLength(600);

  // A lower-priority shard changes the count, while the loaded prefix stays intact.
  responses.get("/data/tabler.json")!(new Response(JSON.stringify({ prefix: "tabler", icons: [["home", "Home", [], 0]] })));
  await vi.advanceTimersByTimeAsync(0);
  expect(results().at(-1)).toMatchObject({ total: 1801, pending: false, icons: [], deleteCount: 0 });
  expect(messages.filter((message) => message.type === "status")).toHaveLength(3);
  expect(results().every((message) => message.icons.length <= 600)).toBe(true);

  send({ type: "search", requestId: 2, query: "home", prefix: "", favoritesOnly: false, favorites: [], limit: 600 });
  expect(results().at(-1)?.icons.map((icon) => icon.id)).toEqual(["tabler:home"]);
  const beforeStalePage = messages.length;
  send({ type: "page", requestId: 1, offset: 1800, limit: 600 });
  expect(messages).toHaveLength(beforeStalePage);
});

it("indexes directly added SVGs with their static resource URL", async () => {
  vi.useFakeTimers();
  const messages: ResultsMessage[] = [];
  const worker = {
    postMessage: (message: ResultsMessage) => messages.push(message),
    onmessage: null as ((event: { data: unknown }) => void) | null,
  };
  const responses = new Map<string, (response: Response) => void>();
  vi.stubGlobal("self", worker);
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => new Promise<Response>((resolve) => responses.set(url, resolve))),
  );
  await import("../src/workers/search.worker");
  const manifest: Manifest = {
    version: "test",
    totalIcons: 1,
    addedIcons: [
      { prefix: "lucide", name: "brand-new", accessor: "BrandNew", conceptIds: [] },
    ],
    collections: [collection("lucide", 0)],
    searchShards: ["/data/lucide.json"],
    concepts: [],
  };
  const send = (data: unknown) => worker.onmessage!({ data });
  send({ type: "init", manifest });
  send({ type: "search", requestId: 1, query: "brand-new", prefix: "", favoritesOnly: false, favorites: [], limit: 600 });
  responses.get("/data/lucide.json")!(
    new Response(JSON.stringify({ prefix: "lucide", icons: [] })),
  );
  await vi.advanceTimersByTimeAsync(220);
  const results = messages.filter((message) => message.type === "results");
  expect(results.at(-1)).toMatchObject({
    total: 1,
    icons: [
      {
        id: "lucide:brand-new",
        accessor: "BrandNew",
        chunk: "/icons/lucide/brand-new.svg",
      },
    ],
  });
});
