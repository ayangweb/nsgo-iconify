/// <reference lib="webworker" />
import {
  IconSearchIndex,
  normalize,
  POPULAR_COLLECTIONS,
  type SearchRequest,
} from "../lib/search";
import { selectionPatch } from "../lib/search-results";
import type { IconTuple, Manifest } from "../lib/types";

type Incoming =
  | { type: "init"; manifest: Manifest }
  | ({ type: "search"; requestId: number } & SearchRequest)
  | { type: "page"; requestId: number; offset: number; limit: number }
  | { type: "retry" };

const worker = self as unknown as DedicatedWorkerGlobalScope;
let manifest: Manifest;
let index: IconSearchIndex;
let pending: string[] = [];
let active = 0;
let failed = new Set<string>();
let latest: (SearchRequest & { requestId: number }) | null = null;
let selection: number[] = [];
let sentTotal = -1;
let sentPending: boolean | null = null;
let sentFailedCount = -1;
let updateTimer: ReturnType<typeof setTimeout> | null = null;
let generation = 0;

function queryPrefixes(query: string): Set<string> {
  const normalized = normalize(query).replace(/\s+/g, " ");
  const exact = manifest.collections.filter(
    (collection) =>
      normalize(collection.prefix) === normalized ||
      normalize(collection.name) === normalized,
  );
  if (exact.length) return new Set(exact.map((collection) => collection.prefix));
  const tokens = normalized.split(/[\s:/]+/);
  return new Set(
    manifest.collections
      .filter((collection) => tokens.includes(collection.prefix))
      .map((collection) => collection.prefix),
  );
}

function status(): void {
  worker.postMessage({
    type: "status",
    loaded: index.size,
    total: manifest.totalIcons,
    indexing: active > 0 || pending.length > 0,
    failedCount: failed.size,
  });
}

function runSearch(force = false): void {
  if (!latest) return;
  try {
    const request = latest;
    const favoritePrefixes = new Set(
      request.favorites.map((id) => id.split(":")[0]),
    );
    const prefixes = queryPrefixes(request.query);
    const needed = manifest.collections.filter(
      (collection) =>
        (!request.prefix ||
          request.prefix === "all" ||
          collection.prefix === request.prefix) &&
        (!request.favoritesOnly || favoritePrefixes.has(collection.prefix)) &&
        (!prefixes.size || prefixes.has(collection.prefix)),
    );
    const pendingForQuery =
      (active > 0 || pending.length > 0) &&
      needed.some(
        (collection) =>
          !index.hasCollection(collection.prefix) &&
          !failed.has(collection.index),
      );
    const failedCount = needed.filter((collection) => failed.has(collection.index)).length;
    const next = index.select(request);
    const patch = selectionPatch(selection, next.indices);
    selection = next.indices;
    if (
      force ||
      patch.deleteCount ||
      patch.indices.length ||
      next.total !== sentTotal ||
      pendingForQuery !== sentPending ||
      failedCount !== sentFailedCount
    ) {
      worker.postMessage({
        type: "results",
        requestId: request.requestId,
        page: force,
        pending: pendingForQuery,
        failedCount,
        total: next.total,
        offset: patch.offset,
        deleteCount: patch.deleteCount,
        icons: index.decode(patch.indices),
      });
      sentTotal = next.total;
      sentPending = pendingForQuery;
      sentFailedCount = failedCount;
    }
  } catch {
    worker.postMessage({
      type: "error",
      requestId: latest.requestId,
    });
  }
}

function scheduleSearch(): void {
  if (updateTimer) return;
  updateTimer = setTimeout(() => {
    updateTimer = null;
    status();
    runSearch();
  }, 220);
}

async function loadNext(): Promise<void> {
  const currentGeneration = generation;
  const url = pending.shift();
  if (!url) return;
  active++;
  try {
    const response = await fetch(url, {
      cache: "force-cache",
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok)
      throw new Error(`Index request failed (${response.status})`);
    const shard = (await response.json()) as {
      prefix: string;
      icons: IconTuple[];
    };
    if (currentGeneration !== generation) return;
    if (!Array.isArray(shard.icons) || typeof shard.prefix !== "string")
      throw new Error("Invalid icon index.");
    const additions: IconTuple[] = (manifest.addedIcons ?? [])
      .filter((icon) => icon.prefix === shard.prefix)
      .map(
        (icon) =>
          [
            icon.name,
            icon.accessor,
            icon.conceptIds ?? [],
            `/icons/${encodeURIComponent(icon.prefix)}/${encodeURIComponent(icon.name)}.svg`,
          ] as IconTuple,
      );
    index.add(shard.prefix, [...shard.icons, ...additions]);
    failed.delete(url);
    // A selected collection is now complete; only background index updates
    // need the coalescing timer.
    if (latest?.prefix === shard.prefix) runSearch();
    scheduleSearch();
  } catch {
    if (currentGeneration === generation) failed.add(url);
  } finally {
    if (currentGeneration === generation) {
      active--;
      scheduleSearch();
      if (pending.length) void loadNext();
      else if (!active) {
        if (updateTimer) clearTimeout(updateTimer);
        updateTimer = null;
        status();
        runSearch();
      }
    }
  }
}

function prioritize(prefix: string): void {
  const url = manifest.collections.find(
    (collection) => collection.prefix === prefix,
  )?.index;
  if (!url) return;
  const position = pending.indexOf(url);
  if (position > 0) {
    pending.splice(position, 1);
    pending.unshift(url);
  }
}

worker.onmessage = (event: MessageEvent<Incoming>) => {
  const message = event.data;
  if (message.type === "init") {
    generation++;
    manifest = message.manifest;
    index = new IconSearchIndex(manifest);
    latest = null;
    selection = [];
    sentTotal = -1;
    sentPending = null;
    sentFailedCount = -1;
    if (updateTimer) clearTimeout(updateTimer);
    updateTimer = null;
    active = 0;
    failed = new Set();
    pending = [...manifest.searchShards];
    for (const prefix of [...POPULAR_COLLECTIONS].reverse()) prioritize(prefix);
    status();
    for (let slot = 0; slot < Math.min(3, pending.length); slot++)
      void loadNext();
  } else if (message.type === "search" && index) {
    latest = message;
    selection = [];
    sentTotal = -1;
    sentPending = null;
    sentFailedCount = -1;
    if (message.favoritesOnly) {
      const prefixes = [
        ...new Set(message.favorites.map((id) => id.split(":")[0])),
      ];
      for (const prefix of prefixes.reverse()) prioritize(prefix);
    }
    for (const prefix of [...queryPrefixes(message.query)].reverse())
      prioritize(prefix);
    prioritize(message.prefix);
    runSearch();
  } else if (
    message.type === "page" &&
    latest &&
    message.requestId === latest.requestId
  ) {
    // Reuse the current ranked prefix and send only the newly appended page.
    // A concurrent shard refresh is handled by the same splice protocol.
    latest = { ...latest, limit: message.offset + message.limit };
    runSearch(true);
  } else if (message.type === "retry" && index) {
    for (const url of failed) if (!pending.includes(url)) pending.push(url);
    failed.clear();
    if (latest) {
      for (const prefix of [...queryPrefixes(latest.query)].reverse()) prioritize(prefix);
      prioritize(latest.prefix);
    }
    status();
    runSearch();
    for (let slot = active; slot < 3 && pending.length; slot++) void loadNext();
  }
};
