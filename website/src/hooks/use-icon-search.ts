"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { IconRecord, Manifest } from "../lib/types";

const PAGE_SIZE = 600;
type Results = { icons: IconRecord[]; total: number };

export function useIconSearch(
  manifest: Manifest | null,
  query: string,
  prefix: string,
  favoritesOnly: boolean,
  favorites: Set<string>,
  category = "",
) {
  const workerRef = useRef<Worker | null>(null);
  const requestRef = useRef(0);
  const [results, setResults] = useState<Results>({ icons: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [indexing, setIndexing] = useState(true);
  const [pending, setPending] = useState(true);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [workerVersion, setWorkerVersion] = useState(0);
  const favoriteKey = favoritesOnly ? [...favorites].sort().join("\u0000") : "";
  const filterKey = `${query}\u0000${prefix}\u0000${favoritesOnly}\u0000${category}\u0000${favoriteKey}`;
  const previousFilter = useRef(filterKey);

  useEffect(() => {
    if (!manifest) return;
    const worker = new Worker(
      new URL("../workers/search.worker.ts", import.meta.url),
      { type: "module" },
    );
    workerRef.current = worker;
    worker.onmessage = (event: MessageEvent) => {
      const message = event.data;
      if (
        message.type === "results" &&
        message.requestId === requestRef.current
      ) {
        setResults({ icons: message.icons, total: message.total });
        setPending(message.pending);
        setLoading(false);
      } else if (message.type === "status") {
        setIndexing(message.indexing);
        setProgress(
          message.total ? Math.min(1, message.loaded / message.total) : 0,
        );
        setError(message.error);
      } else if (
        message.type === "error" &&
        message.requestId === requestRef.current
      ) {
        setError(message.message);
        setLoading(false);
        setPending(false);
      }
    };
    worker.onerror = () => {
      setError("搜索服务加载失败，请重试或刷新页面。");
      setLoading(false);
      setIndexing(false);
      setPending(false);
    };
    worker.postMessage({ type: "init", manifest });
    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, [manifest, workerVersion]);

  useEffect(() => {
    if (!manifest || !workerRef.current) return;
    const changed = previousFilter.current !== filterKey;
    previousFilter.current = filterKey;
    // Invalidate the old query immediately, including during the debounce window.
    const requestId = ++requestRef.current;
    if (changed && limit !== PAGE_SIZE) {
      setLimit(PAGE_SIZE);
      return;
    }
    setLoading(true);
    const timer = setTimeout(
      () => {
        workerRef.current?.postMessage({
          type: "search",
          requestId,
          query,
          prefix,
          favoritesOnly,
          favorites: favoriteKey ? favoriteKey.split("\u0000") : [],
          limit,
          category,
        });
      },
      query ? 100 : 0,
    );
    return () => clearTimeout(timer);
  }, [
    manifest,
    query,
    prefix,
    favoritesOnly,
    favoriteKey,
    limit,
    workerVersion,
    filterKey,
    category,
  ]);

  const retry = useCallback(() => {
    setError(null);
    if (workerRef.current && indexing)
      workerRef.current.postMessage({ type: "retry" });
    else {
      setIndexing(true);
      setProgress(0);
      setLoading(true);
      setWorkerVersion((value) => value + 1);
    }
  }, [indexing]);
  const loadMore = useCallback(
    () => setLimit((value) => value + PAGE_SIZE),
    [],
  );

  return {
    ...results,
    loading,
    indexing,
    pending,
    progress,
    error,
    retry,
    loadMore,
    hasMore: results.icons.length < results.total,
  };
}
