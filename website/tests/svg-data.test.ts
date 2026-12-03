import { describe, expect, it, vi } from "vitest";
import { createSvgSelection, SvgDataCache, type SvgChunk } from "../src/lib/svg-data";

function requests() {
  const pending = new Map<string, ((response: Response) => void)[]>();
  const fetcher = vi.fn((input: string | URL | Request) => {
    const url = String(input);
    return new Promise<Response>((resolve) => {
      const responses = pending.get(url) ?? [];
      responses.push(resolve);
      pending.set(url, responses);
    });
  });
  return {
    fetcher,
    finish(url: string, value: SvgChunk | string = {}, ok = true) {
      const resolve = pending.get(url)?.shift();
      if (!resolve) throw new Error(`No request for ${url}`);
      resolve({
        ok,
        status: ok ? 200 : 500,
        json: async () => value,
        text: async () => typeof value === "string" ? value : JSON.stringify(value),
      } as Response);
    },
  };
}

async function flush() {
  for (let turn = 0; turn < 8; turn++) await Promise.resolve();
}

describe("viewport SVG data", () => {
  it("publishes each completed chunk and projects only requested icon IDs", async () => {
    const network = requests();
    const cache = new SvgDataCache(48, 4, network.fetcher);
    const selection = createSvgSelection(cache, [["a:first", "/a"], ["b:second", "/b"]]);
    const listener = vi.fn();
    const unsubscribe = selection.subscribe(listener);
    expect(selection.getSnapshot().loading).toBe(true);

    const chunk = { "a:first": "<svg id='first'/>" };
    // A chunk can contain thousands of unrelated payloads. They must not even
    // be enumerated when a viewport selects one icon from it.
    Object.defineProperty(chunk, "a:unused", {
      enumerable: true,
      get: () => { throw new Error("Unrelated SVG was read"); },
    });
    network.finish("/a", chunk);
    await flush();
    expect(selection.getSnapshot()).toEqual({
      svgs: { "a:first": "<svg id='first'/>" }, loading: true, error: false,
    });
    expect(listener).toHaveBeenCalledTimes(1);

    network.finish("/b", { "b:second": "<svg id='second'/>" });
    await flush();
    expect(selection.getSnapshot()).toEqual({
      svgs: { "a:first": "<svg id='first'/>", "b:second": "<svg id='second'/>" },
      loading: false, error: false,
    });
    unsubscribe();
  });

  it("deduplicates grid/detail requests and exposes cached icons synchronously", async () => {
    const network = requests();
    const cache = new SvgDataCache(48, 4, network.fetcher);
    const first = createSvgSelection(cache, [["a:first", "/a"]]);
    const second = createSvgSelection(cache, [["a:second", "/a"]]);
    const stopFirst = first.subscribe(vi.fn());
    const stopSecond = second.subscribe(vi.fn());
    expect(network.fetcher).toHaveBeenCalledTimes(1);
    network.finish("/a", { "a:first": "one", "a:second": "two" });
    await flush();
    const snapshot = first.getSnapshot();
    expect(first.getSnapshot()).toBe(snapshot);
    expect(second.getSnapshot().svgs).toEqual({ "a:second": "two" });
    expect(createSvgSelection(cache, [["a:second", "/a"]]).getSnapshot()).toEqual({
      svgs: { "a:second": "two" }, loading: false, error: false,
    });
    stopFirst();
    stopSecond();
  });

  it("retries failed chunks without refetching or removing successful previews", async () => {
    const network = requests();
    const cache = new SvgDataCache(48, 4, network.fetcher);
    const selection = createSvgSelection(cache, [["a:one", "/a"], ["b:two", "/b"]]);
    const unsubscribe = selection.subscribe(vi.fn());
    network.finish("/a", { "a:one": "one" });
    network.finish("/b", {}, false);
    await flush();
    expect(selection.getSnapshot()).toEqual({
      svgs: { "a:one": "one" }, loading: false, error: true,
    });
    selection.retry();
    expect(network.fetcher.mock.calls.map(([url]) => url)).toEqual(["/a", "/b", "/b"]);
    expect(selection.getSnapshot()).toEqual({
      svgs: { "a:one": "one" }, loading: true, error: false,
    });
    network.finish("/b", { "b:two": "two" });
    await flush();
    expect(selection.getSnapshot().error).toBe(false);
    expect(selection.getSnapshot().svgs).toEqual({ "a:one": "one", "b:two": "two" });
    unsubscribe();
  });

  it("bounds active requests and discards queued chunks after scrolling away", async () => {
    const network = requests();
    const cache = new SvgDataCache(48, 1, network.fetcher);
    const oldSelection = createSvgSelection(cache, [["a:one", "/a"], ["b:two", "/b"]]);
    const oldListener = vi.fn();
    const stopOld = oldSelection.subscribe(oldListener);
    expect(network.fetcher).toHaveBeenCalledTimes(1);
    stopOld();
    const current = createSvgSelection(cache, [["c:three", "/c"]]);
    const stopCurrent = current.subscribe(vi.fn());
    network.finish("/a", { "a:one": "one" });
    await flush();
    expect(network.fetcher.mock.calls.map(([url]) => url)).toEqual(["/a", "/c"]);
    expect(oldListener).not.toHaveBeenCalled();
    expect(current.getSnapshot().svgs).toEqual({});
    network.finish("/c", { "c:three": "three" });
    await flush();
    expect(current.getSnapshot().svgs).toEqual({ "c:three": "three" });
    stopCurrent();
  });

  it("evicts settled chunks while retaining mounted previews and in-flight deduplication", async () => {
    const network = requests();
    const cache = new SvgDataCache(1, 4, network.fetcher);
    const first = createSvgSelection(cache, [["a:one", "/a"]]);
    const second = createSvgSelection(cache, [["b:two", "/b"]]);
    const slow = createSvgSelection(cache, [["c:three", "/c"]]);
    const stops = [first, second, slow].map((selection) => selection.subscribe(vi.fn()));
    network.finish("/a", { "a:one": "one" });
    await flush();
    const firstSnapshot = first.getSnapshot();
    network.finish("/b", { "b:two": "two" });
    await flush();
    expect(cache.get("/a")).toBeUndefined();
    expect(first.getSnapshot()).toBe(firstSnapshot);
    const stopSlowAgain = slow.subscribe(vi.fn());
    expect(network.fetcher.mock.calls.map(([url]) => url)).toEqual(["/a", "/b", "/c"]);
    network.finish("/c", { "c:three": "three" });
    await flush();
    for (const stop of stops) stop();
    stopSlowAgain();
  });

  it("reports missing icon payloads and needs no requests for an empty viewport", async () => {
    const network = requests();
    const cache = new SvgDataCache(48, 4, network.fetcher);
    const empty = createSvgSelection(cache, []);
    const stopEmpty = empty.subscribe(vi.fn());
    expect(empty.getSnapshot()).toEqual({ svgs: {}, loading: false, error: false });
    expect(network.fetcher).not.toHaveBeenCalled();
    const missing = createSvgSelection(cache, [["a:missing", "/a"]]);
    const stopMissing = missing.subscribe(vi.fn());
    network.finish("/a");
    await flush();
    expect(missing.getSnapshot()).toEqual({ svgs: {}, loading: false, error: true });
    missing.retry();
    network.finish("/a", { "a:missing": "restored" });
    await flush();
    expect(missing.getSnapshot()).toEqual({
      svgs: { "a:missing": "restored" }, loading: false, error: false,
    });
    stopEmpty();
    stopMissing();
  });

  it("loads directly added SVG files without a JSON chunk", async () => {
    const network = requests();
    const cache = new SvgDataCache(48, 4, network.fetcher);
    const selection = createSvgSelection(cache, [
      ["lucide:brand-new", "/icons/lucide/brand-new.svg"],
    ]);
    const unsubscribe = selection.subscribe(vi.fn());
    expect(network.fetcher).toHaveBeenCalledWith(
      "/icons/lucide/brand-new.svg",
      { signal: expect.any(AbortSignal) },
    );
    network.finish(
      "/icons/lucide/brand-new.svg",
      '<svg viewBox="0 0 24 24"><path d="M0 0"/></svg>',
    );
    await flush();
    expect(selection.getSnapshot()).toEqual({
      svgs: {
        "lucide:brand-new": '<svg viewBox="0 0 24 24"><path d="M0 0"/></svg>',
      },
      loading: false,
      error: false,
    });
    unsubscribe();
  });

  it("rejects active or externally linked directly added SVGs", async () => {
    const network = requests();
    const cache = new SvgDataCache(48, 4, network.fetcher);
    const selection = createSvgSelection(cache, [
      ["lucide:unsafe", "/icons/lucide/unsafe.svg"],
    ]);
    const unsubscribe = selection.subscribe(vi.fn());
    network.finish(
      "/icons/lucide/unsafe.svg",
      '<svg onload="alert(1)"><path d="M0 0"/></svg>',
    );
    await flush();
    expect(selection.getSnapshot()).toEqual({
      svgs: {},
      loading: false,
      error: true,
    });
    unsubscribe();
  });

  it("renders request-local seeds before hydration and shares them without fetching", () => {
    const network = requests();
    const cache = new SvgDataCache(48, 4, network.fetcher);
    const chunks = { "/a": { "a:one": "one", "a:two": "two" } };
    const first = createSvgSelection(cache, [["a:one", "/a"]], chunks);
    expect(first.getServerSnapshot()).toEqual({
      svgs: { "a:one": "one" }, loading: false, error: false,
    });
    expect(first.getServerSnapshot()).toBe(first.getServerSnapshot());
    expect(first.getSnapshot()).toBe(first.getServerSnapshot());
    // Merely rendering one request must not mutate the shared module cache.
    expect(cache.get("/a")).toBeUndefined();
    const otherRequest = createSvgSelection(cache, [["a:one", "/a"]]);
    expect(otherRequest.getServerSnapshot().svgs).toEqual({});

    const stop = first.subscribe(vi.fn());
    const detail = createSvgSelection(cache, [["a:two", "/a"]]);
    const stopDetail = detail.subscribe(vi.fn());
    expect(detail.getSnapshot().svgs).toEqual({ "a:two": "two" });
    expect(detail.getServerSnapshot().svgs).toEqual({});
    expect(network.fetcher).not.toHaveBeenCalled();
    stop();
    stopDetail();
  });

  it("warms upcoming chunks once and cancels queued prefetches after direction changes", async () => {
    const network = requests();
    const cache = new SvgDataCache(48, 1, network.fetcher);
    const stop = cache.prefetch(["/a", "/b", "/a"]);
    expect(network.fetcher).toHaveBeenCalledTimes(1);
    stop();
    network.finish("/a", { "a:one": "one" });
    await flush();
    expect(network.fetcher).toHaveBeenCalledTimes(1);
    const selection = createSvgSelection(cache, [["a:one", "/a"]]);
    expect(selection.getSnapshot().svgs).toEqual({ "a:one": "one" });
    const stopAgain = cache.prefetch(["/a"]);
    expect(network.fetcher).toHaveBeenCalledTimes(1);
    stopAgain();
  });

  it("uses a new server seed to recover a previous network error", async () => {
    const network = requests();
    const cache = new SvgDataCache(48, 4, network.fetcher);
    const detail = createSvgSelection(cache, [["a:one", "/a"]]);
    const listener = vi.fn();
    const stopDetail = detail.subscribe(listener);
    network.finish("/a", {}, false);
    await flush();
    expect(detail.getSnapshot().error).toBe(true);

    const page = createSvgSelection(cache, [["a:one", "/a"]], {
      "/a": { "a:one": "restored" },
    });
    expect(page.getSnapshot().svgs).toEqual({ "a:one": "restored" });
    const stopPage = page.subscribe(vi.fn());
    expect(detail.getSnapshot()).toEqual({
      svgs: { "a:one": "restored" }, loading: false, error: false,
    });
    expect(listener).toHaveBeenCalledTimes(2);
    expect(network.fetcher).toHaveBeenCalledTimes(1);
    stopPage();
    stopDetail();
  });
});
