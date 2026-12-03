"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { IconRecord } from "@/lib/types";
import { createSvgSelection, SvgDataCache, type SvgInitialChunks } from "@/lib/svg-data";

const cache = new SvgDataCache();

/** Only request SVG chunks intersecting the virtual viewport or open detail. */
export function useSvgData(icons: IconRecord[], initialChunks?: SvgInitialChunks) {
  // Use IDs as well as URLs: scrolling within an already cached chunk must
  // immediately expose the new icons without copying its other SVG payloads.
  const key = JSON.stringify(icons.map((icon) => [icon.id, icon.chunk]));
  const selection = useMemo(
    () => createSvgSelection(cache, JSON.parse(key) as [string, string][], initialChunks),
    [key, initialChunks],
  );
  const snapshot = useSyncExternalStore(
    selection.subscribe,
    selection.getSnapshot,
    selection.getServerSnapshot,
  );
  return { ...snapshot, retry: selection.retry };
}

/** Fetch ahead of scrolling without making background work block the UI. */
export function useSvgPrefetch(icons: IconRecord[], initialChunks?: SvgInitialChunks) {
  const key = JSON.stringify([...new Set(icons.map((icon) => icon.chunk))]);
  useEffect(() => {
    if (initialChunks) cache.seed(initialChunks);
    return cache.prefetch(JSON.parse(key) as string[]);
  }, [key, initialChunks]);
}
