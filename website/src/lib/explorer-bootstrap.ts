import { readFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { brotliDecompress } from "node:zlib";
import { POPULAR_COLLECTIONS } from "./search";
import {
  decodeIcon,
  type ExplorerBootstrap,
  type Manifest,
  type SearchShard,
} from "./types";
import type { SvgChunk } from "./svg-data";

export type ExplorerSearchParams = Record<string, string | string[] | undefined>;

const decompress = promisify(brotliDecompress);
const assets = new Map<string, Promise<unknown>>();
const ASSET_CACHE_SIZE = 16;
const FIRST_PAGE_SIZE = 128;
// Full chunks also enter the RSC payload. Complex illustration/flag packs can
// contain megabytes in their first chunk, so let those use the client loader.
const SVG_BOOTSTRAP_BYTES = 256 * 1024;

/** Only URLs from the checked-in manifest reach this server-side reader. */
function readAsset<T>(url: string): Promise<T> {
  const cached = assets.get(url);
  if (cached) {
    assets.delete(url);
    assets.set(url, cached);
    return cached as Promise<T>;
  }
  const loading = readFile(path.join(process.cwd(), "public", url))
    .then((data) => url.endsWith(".br") ? decompress(data) : data)
    .then((data) => JSON.parse(data.toString()) as T);
  assets.set(url, loading);
  while (assets.size > ASSET_CACHE_SIZE) assets.delete(assets.keys().next().value!);
  void loading.catch(() => {
    if (assets.get(url) === loading) assets.delete(url);
  });
  return loading;
}

export async function createExplorerBootstrap(
  manifest: Manifest,
  params: ExplorerSearchParams,
): Promise<ExplorerBootstrap> {
  const first = (key: string) => {
    const value = params[key];
    return Array.isArray(value) ? value[0] : value;
  };
  const requestedPrefix = first("set") ?? "";
  const prefix = manifest.collections.some((item) => item.prefix === requestedPrefix)
    ? requestedPrefix
    : "";
  const initial: ExplorerBootstrap = {
    query: (first("q") ?? "").slice(0, 160),
    prefix,
    view: first("view") === "favorites" ? "favorites" : "all",
    searchType: first("type") === "collections" ? "collections" : "icons",
    icons: [],
    total: 0,
    svgChunks: {},
  };
  // Search stays in the worker; favorites belong to this browser's storage.
  if (initial.query.trim() || initial.view === "favorites") return initial;
  const collection = prefix
    ? manifest.collections.find((item) => item.prefix === prefix)
    : POPULAR_COLLECTIONS.flatMap((popular) =>
        manifest.collections.find((item) => item.prefix === popular) ?? [],
      )[0] ?? manifest.collections[0];
  if (!collection) return initial;

  try {
    const index = await readAsset<SearchShard>(collection.index);
    const icons = index.icons.slice(0, FIRST_PAGE_SIZE)
      .map((tuple) => decodeIcon(tuple, collection, manifest.concepts));
    const chunks = await Promise.all(
      [...new Set(icons.map((icon) => icon.chunk))].map(async (url) =>
        [url, await readAsset<SvgChunk>(url)] as const,
      ),
    );
    const svgBytes = chunks.reduce(
      (bytes, [, chunk]) => bytes + Buffer.byteLength(JSON.stringify(chunk)),
      0,
    );
    if (svgBytes > SVG_BOOTSTRAP_BYTES) return initial;
    return {
      ...initial,
      icons,
      total: prefix ? collection.count : manifest.totalIcons,
      svgChunks: Object.fromEntries(chunks),
    };
  } catch (error) {
    // A missing server asset can still recover through the normal client fetch.
    console.error("Could not prepare the initial icon previews.", error);
    return initial;
  }
}
