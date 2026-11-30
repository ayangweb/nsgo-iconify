"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { applySearchPatch } from "../lib/search-results";
import type { IconRecord, Manifest } from "../lib/types";

const PAGE_SIZE = 600;
type SearchError = { kind: "indexes"; count: number } | { kind: "worker" | "search" };
type Results = { icons: IconRecord[]; total: number; requestId: number };
const INITIAL_RESULTS: Results = { icons: [], total: 0, requestId: 0 };

export function useIconSearch(
  manifest: Manifest | null,
  query: string,
  prefix: string,
  favoritesOnly: boolean,
  favorites: Set<string>,
) {
  const workerRef = useRef<Worker | null>(null);
  const requestRef = useRef(0);
  const pagingRef = useRef(false);
  const resultsRef = useRef<Results>(INITIAL_RESULTS);
  const [results, setResults] = useState<Results>(INITIAL_RESULTS);
  const [loading, setLoading] = useState(true);
  const [indexing, setIndexing] = useState(true);
  const [pending, setPending] = useState(true);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<SearchError | null>(null);
  const [workerVersion, setWorkerVersion] = useState(0);
  const favoriteKey = favoritesOnly ? [...favorites].sort().join("\u0000") : "";

  useLayoutEffect(() => {
    // Invalidate before paint, including the debounce window and any queued
    // reply from the previous worker. Worker creation stays in the effect below.
    requestRef.current++;
    pagingRef.current = false;
  }, [manifest, query, prefix, favoritesOnly, favoriteKey, workerVersion]);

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
        const previous = resultsRef.current;
        const icons = applySearchPatch(
          previous.requestId === message.requestId ? previous.icons : [],
          message,
        );
        if (
          icons !== previous.icons ||
          message.total !== previous.total ||
          message.requestId !== previous.requestId
        ) {
          const next = {
            icons,
            total: message.total,
            requestId: message.requestId,
          };
          resultsRef.current = next;
          setResults(next);
        }
        setPending(message.pending);
        if (message.page) pagingRef.current = false;
        if (!pagingRef.current) setLoading(false);
      } else if (message.type === "status") {
        setIndexing(message.indexing);
        setProgress(
          message.total ? Math.min(1, message.loaded / message.total) : 0,
        );
        setError(message.failedCount ? { kind: "indexes", count: message.failedCount } : null);
      } else if (
        message.type === "error" &&
        message.requestId === requestRef.current
      ) {
        setError({ kind: "search" });
        pagingRef.current = false;
        setLoading(false);
        setPending(false);
      }
    };
    worker.onerror = () => {
      setError({ kind: "worker" });
      pagingRef.current = false;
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
    const requestId = requestRef.current;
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
          limit: PAGE_SIZE,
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
    workerVersion,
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
  const loadMore = useCallback(() => {
    const worker = workerRef.current;
    const current = resultsRef.current;
    if (
      !worker ||
      pagingRef.current ||
      current.requestId !== requestRef.current ||
      current.icons.length >= current.total
    )
      return;
    pagingRef.current = true;
    setLoading(true);
    worker.postMessage({
      type: "page",
      requestId: requestRef.current,
      offset: current.icons.length,
      limit: PAGE_SIZE,
    });
  }, []);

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
