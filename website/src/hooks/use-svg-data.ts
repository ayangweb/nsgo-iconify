"use client";

import { useEffect, useMemo, useState } from "react";
import type { IconRecord } from "@/lib/types";

type Chunk = Record<string, string>;
const chunks = new Map<string, Promise<Chunk>>();
const MAX_CACHED_CHUNKS = 48;

function getChunk(url: string): Promise<Chunk> {
  const cached = chunks.get(url);
  if (cached) {
    chunks.delete(url);
    chunks.set(url, cached);
    return cached;
  }
  const request = fetch(url)
    .then(async (response) => {
      if (!response.ok)
        throw new Error(`预览资源请求失败 (${response.status})`);
      return response.json() as Promise<Chunk>;
    })
    .catch((error: unknown) => {
      chunks.delete(url);
      throw error;
    });
  chunks.set(url, request);
  while (chunks.size > MAX_CACHED_CHUNKS) {
    const oldest = chunks.keys().next().value;
    if (oldest) chunks.delete(oldest);
    else break;
  }
  return request;
}

/** Only request SVG chunks intersecting the virtual viewport or open detail. */
export function useSvgData(icons: IconRecord[]) {
  const urls = useMemo(
    () => [...new Set(icons.map((icon) => icon.chunk))].sort(),
    [icons],
  );
  const key = urls.join("|");
  const [state, setState] = useState<{
    key: string;
    svgs: Chunk;
    error: boolean;
  }>({ key: "", svgs: {}, error: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    // Retain only the current viewport; chunk reuse is bounded in the LRU above.
    Promise.allSettled(urls.map(getChunk)).then((results) => {
      if (!active) return;
      const svgs: Chunk = {};
      let error = false;
      for (const result of results) {
        if (result.status === "fulfilled") Object.assign(svgs, result.value);
        else error = true;
      }
      setState({ key, svgs, error });
    });
    return () => {
      active = false;
    };
    // The URL signature describes all inputs, independent of viewport ordering.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);
  return {
    svgs: state.svgs,
    loading: state.key !== key,
    error: state.key === key && state.error,
    retry: () => setAttempt((value) => value + 1),
  };
}
