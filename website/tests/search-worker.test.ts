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
  failedCount: number;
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

async function createWorkerHarness(collections: Collection[]) {
  vi.useFakeTimers();
  const messages: ResultsMessage[] = [];
  const worker = {
    postMessage: (message: ResultsMessage) => messages.push(message),
    onmessage: null as ((event: { data: unknown }) => void) | null,
  };
  const responses = new Map<string, (response: Response) => void>();
  const fetcher = vi.fn((url: string) => new Promise<Response>((resolve) => responses.set(url, resolve)));
  vi.stubGlobal("self", worker);
  vi.stubGlobal("fetch", fetcher);
  await import("../src/workers/search.worker");
  const send = (data: unknown) => worker.onmessage!({ data });
  const results = () => messages.filter((message) => message.type === "results");
  const manifest: Manifest = {
    version: "test",
    totalIcons: collections.reduce((total, item) => total + item.count, 0),
    collections,
    searchShards: collections.map((item) => item.index),
    concepts: [],
  };
  send({ type: "init", manifest });
  return {
    messages,
    fetcher,
    send,
    results,
    search(requestId: number, overrides: Record<string, unknown> = {}) {
      send({ type: "search", requestId, query: "", prefix: "", favoritesOnly: false, favorites: [], limit: 600, ...overrides });
    },
    respond(prefix: string, icons: IconTuple[], status = 200) {
      const url = `/data/${prefix}.json`;
      const resolve = responses.get(url);
      if (!resolve) throw new Error(`No pending request for ${url}`);
      responses.delete(url);
      resolve(new Response(JSON.stringify({ prefix, icons }), { status }));
    },
  };
}

it("reports only failed indexes relevant to the current collection, query or favorites", async () => {
  const harness = await createWorkerHarness([collection("lucide", 1), collection("tabler", 1)]);
  harness.search(1, { prefix: "lucide" });
  harness.respond("lucide", [["home", "Home", [], 0]]);
  await vi.advanceTimersByTimeAsync(0);
  harness.respond("tabler", [], 503);
  await vi.advanceTimersByTimeAsync(220);
  expect(harness.messages.filter((message) => message.type === "status").at(-1))
    .toMatchObject({ failedCount: 1, indexing: false });
  expect(harness.results().at(-1)).toMatchObject({ requestId: 1, failedCount: 0, pending: false, total: 1 });

  const cases = [
    { options: { prefix: "lucide" }, failedCount: 0, total: 1 },
    { options: { prefix: "tabler" }, failedCount: 1, total: 0 },
    { options: { query: "lucide:home" }, failedCount: 0, total: 1 },
    { options: { query: "tabler:home" }, failedCount: 1, total: 0 },
    { options: { favoritesOnly: true, favorites: ["lucide:home"] }, failedCount: 0, total: 1 },
    { options: { favoritesOnly: true, favorites: ["tabler:home"] }, failedCount: 1, total: 0 },
    { options: { favoritesOnly: true, favorites: [] }, failedCount: 0, total: 0 },
    { options: {}, failedCount: 1, total: 1 },
  ];
  for (const [index, scenario] of cases.entries()) {
    const requestId = index + 2;
    harness.search(requestId, scenario.options);
    expect(harness.results().at(-1)).toMatchObject({
      requestId,
      failedCount: scenario.failedCount,
      total: scenario.total,
      pending: false,
    });
  }
});

it("publishes recovery for the current request and ignores a page from the failed request", async () => {
  const harness = await createWorkerHarness([collection("lucide", 1), collection("tabler", 1)]);
  harness.search(1, { prefix: "tabler" });
  harness.respond("lucide", [["home", "Home", [], 0]]);
  await vi.advanceTimersByTimeAsync(0);
  harness.respond("tabler", [], 503);
  await vi.advanceTimersByTimeAsync(220);
  expect(harness.results().at(-1)).toMatchObject({ requestId: 1, failedCount: 1, pending: false, total: 0 });

  harness.send({ type: "retry" });
  expect(harness.fetcher.mock.calls.map(([url]) => url))
    .toEqual(["/data/lucide.json", "/data/tabler.json", "/data/tabler.json"]);
  expect(harness.results().at(-1)).toMatchObject({ requestId: 1, failedCount: 0, pending: true });

  // A user changes the target while retrying. The shared index may finish, but
  // neither the old page request nor the retry response can restore that target.
  harness.search(2, { prefix: "lucide" });
  expect(harness.results().at(-1)).toMatchObject({ requestId: 2, failedCount: 0, pending: false, total: 1 });
  const beforeStalePage = harness.messages.length;
  harness.send({ type: "page", requestId: 1, offset: 600, limit: 600 });
  expect(harness.messages).toHaveLength(beforeStalePage);
  harness.respond("tabler", [["search", "Search", [], 0]]);
  await vi.advanceTimersByTimeAsync(220);
  expect(harness.messages.filter((message) => message.type === "status").at(-1))
    .toMatchObject({ failedCount: 0, indexing: false });
  expect(harness.results().at(-1)).toMatchObject({ requestId: 2, failedCount: 0, total: 1 });
  expect(harness.results().at(-1)?.icons.map((icon) => icon.id)).toEqual(["lucide:home"]);

  harness.search(3, { prefix: "tabler" });
  expect(harness.results().at(-1)).toMatchObject({ requestId: 3, failedCount: 0, pending: false, total: 1 });
  expect(harness.results().at(-1)?.icons.map((icon) => icon.id)).toEqual(["tabler:search"]);
});

it("notifies the current request when retry clears failures before its data changes", async () => {
  const harness = await createWorkerHarness([collection("tabler", 1)]);
  harness.search(1, { prefix: "tabler" });
  harness.respond("tabler", [], 503);
  await vi.advanceTimersByTimeAsync(220);
  expect(harness.results().at(-1)).toMatchObject({ failedCount: 1, pending: false, total: 0 });
  const beforeRetry = harness.results().length;

  harness.send({ type: "retry" });
  expect(harness.results()).toHaveLength(beforeRetry + 1);
  expect(harness.results().at(-1)).toMatchObject({ requestId: 1, failedCount: 0, pending: true, icons: [], total: 0 });
  harness.respond("tabler", [["search", "Search", [], 0]]);
  await vi.advanceTimersByTimeAsync(0);
  expect(harness.results().at(-1)).toMatchObject({ requestId: 1, failedCount: 0, pending: false, total: 1 });
  expect(harness.results().at(-1)?.icons.map((icon) => icon.id)).toEqual(["tabler:search"]);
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
