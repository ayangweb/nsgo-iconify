/// <reference lib="webworker" />
import {
  IconSearchIndex,
  POPULAR_COLLECTIONS,
  type SearchRequest,
} from "../lib/search";
import type { IconTuple, Manifest } from "../lib/types";

type Incoming =
  | { type: "init"; manifest: Manifest }
  | ({ type: "search"; requestId: number } & SearchRequest)
  | { type: "retry" };

const worker = self as unknown as DedicatedWorkerGlobalScope;
let manifest: Manifest;
let index: IconSearchIndex;
let pending: string[] = [];
let active = 0;
let failed = new Set<string>();
let latest: (SearchRequest & { requestId: number }) | null = null;
let updateTimer: ReturnType<typeof setTimeout> | null = null;
let generation = 0;

function status(): void {
  worker.postMessage({
    type: "status",
    loaded: index.size,
    total: manifest.totalIcons,
    indexing: active > 0 || pending.length > 0,
    error: failed.size ? `${failed.size} 个图标集索引加载失败，请重试。` : null,
  });
}

function runSearch(): void {
  if (!latest) return;
  try {
    const request = latest;
    const favoritePrefixes = new Set(
      request.favorites.map((id) => id.split(":")[0]),
    );
    const queryTokens = request.query.toLowerCase().split(/[\s:/]+/);
    const queryPrefixes = new Set(
      manifest.collections
        .filter((collection) => queryTokens.includes(collection.prefix))
        .map((collection) => collection.prefix),
    );
    const needed = manifest.collections.filter(
      (collection) =>
        (!request.prefix ||
          request.prefix === "all" ||
          collection.prefix === request.prefix) &&
        (!request.category ||
          request.category === "all" ||
          collection.category === request.category) &&
        (!request.favoritesOnly || favoritePrefixes.has(collection.prefix)) &&
        (!queryPrefixes.size || queryPrefixes.has(collection.prefix)),
    );
    const pendingForQuery =
      (active > 0 || pending.length > 0) &&
      needed.some(
        (collection) =>
          !index.hasCollection(collection.prefix) &&
          !failed.has(collection.index),
      );
    worker.postMessage({
      type: "results",
      requestId: request.requestId,
      pending: pendingForQuery,
      ...index.search(request),
    });
  } catch (error) {
    worker.postMessage({
      type: "error",
      requestId: latest.requestId,
      message: error instanceof Error ? error.message : "搜索索引暂时不可用。",
    });
  }
}

function scheduleSearch(): void {
  if (updateTimer) return;
  updateTimer = setTimeout(() => {
    updateTimer = null;
    runSearch();
  }, 220);
}

async function loadNext(): Promise<void> {
  const currentGeneration = generation;
  const url = pending.shift();
  if (!url) return;
  active++;
  try {
    const response = await fetch(url, { cache: "force-cache" });
    if (!response.ok)
      throw new Error(`Index request failed (${response.status})`);
    const shard = (await response.json()) as {
      prefix: string;
      icons: IconTuple[];
    };
    if (currentGeneration !== generation) return;
    if (!Array.isArray(shard.icons) || typeof shard.prefix !== "string")
      throw new Error("Invalid icon index.");
    index.add(shard.prefix, shard.icons);
    failed.delete(url);
    scheduleSearch();
  } catch {
    if (currentGeneration === generation) failed.add(url);
  } finally {
    if (currentGeneration === generation) {
      active--;
      status();
      if (pending.length) void loadNext();
      else if (!active) {
        if (updateTimer) clearTimeout(updateTimer);
        updateTimer = null;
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
    active = 0;
    failed = new Set();
    pending = [...manifest.searchShards];
    for (const prefix of [...POPULAR_COLLECTIONS].reverse()) prioritize(prefix);
    status();
    for (let slot = 0; slot < Math.min(3, pending.length); slot++)
      void loadNext();
  } else if (message.type === "search" && index) {
    latest = message;
    if (message.favoritesOnly) {
      const prefixes = [
        ...new Set(message.favorites.map((id) => id.split(":")[0])),
      ];
      for (const prefix of prefixes.reverse()) prioritize(prefix);
    }
    const queryTokens = message.query.toLowerCase().split(/[\s:/]+/);
    for (const collection of [...manifest.collections].reverse()) {
      if (queryTokens.includes(collection.prefix))
        prioritize(collection.prefix);
    }
    prioritize(message.prefix);
    runSearch();
  } else if (message.type === "retry" && index) {
    for (const url of failed) if (!pending.includes(url)) pending.push(url);
    failed.clear();
    status();
    for (let slot = active; slot < 3 && pending.length; slot++) void loadNext();
  }
};
