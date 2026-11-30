"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { IconRecord } from "@/lib/types";
import { createSvgSelection, SvgDataCache } from "@/lib/svg-data";

const cache = new SvgDataCache();

/** Only request SVG chunks intersecting the virtual viewport or open detail. */
export function useSvgData(icons: IconRecord[]) {
  // Use IDs as well as URLs: scrolling within an already cached chunk must
  // immediately expose the new icons without copying its other SVG payloads.
  const key = JSON.stringify(icons.map((icon) => [icon.id, icon.chunk]));
  const selection = useMemo(
    () => createSvgSelection(cache, JSON.parse(key) as [string, string][]),
    [key],
  );
  const snapshot = useSyncExternalStore(
    selection.subscribe,
    selection.getSnapshot,
    selection.getServerSnapshot,
  );
  return { ...snapshot, retry: selection.retry };
}
