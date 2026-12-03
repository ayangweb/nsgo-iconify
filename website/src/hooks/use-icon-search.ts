"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import {
  createSearchState,
  searchStateReducer,
  type SearchError,
  type SearchSnapshot,
} from "@/lib/icon-search-state";
import type { IconRecord, Manifest } from "@/lib/types";

const PAGE_SIZE = 600;

export function useIconSearch(
  manifest: Manifest | null,
  query: string,
  prefix: string,
  favoritesOnly: boolean,
  favorites: Set<string>,
  initial: { icons: IconRecord[]; total: number },
) {
  const favoriteKey = favoritesOnly ? [...favorites].sort().join("\u0000") : "";
  const targetKey = JSON.stringify([query, prefix, favoritesOnly, favoriteKey]);
  const selection = useMemo(
    () => ({ key: targetKey, query, prefix, favoritesOnly }),
    [targetKey, query, prefix, favoritesOnly],
  );
  const [state, dispatch] = useReducer(
    searchStateReducer,
    { selection, initial },
    ({ selection, initial }) => createSearchState(selection, initial),
  );
  const workerRef = useRef<Worker | null>(null);
  const requestRef = useRef(0);
  const pagingRef = useRef(false);
  const [background, setBackground] = useState({ indexing: true, progress: 0, failedCount: 0 });
  const [workerVersion, setWorkerVersion] = useState(0);

  useLayoutEffect(() => {
    // Invalidate before paint and before the debounce: even A → B → A creates
    // a new generation, so an old worker reply or prepared viewport cannot win.
    const requestId = ++requestRef.current;
    pagingRef.current = false;
    dispatch({ type: "start", requestId, selection });
  }, [manifest, selection, workerVersion]);

  useEffect(() => {
    if (!manifest) return;
    let active = true;
    let worker: Worker;
    try {
      worker = new Worker(
        new URL("../workers/search.worker.ts", import.meta.url),
        { type: "module" },
      );
    } catch {
      queueMicrotask(() => {
        if (!active) return;
        dispatch({ type: "error", requestId: requestRef.current, error: { kind: "worker" } });
        setBackground((previous) => ({ ...previous, indexing: false }));
      });
      return () => { active = false; };
    }
    workerRef.current = worker;
    worker.onmessage = (event: MessageEvent) => {
      if (!active) return;
      const message = event.data;
      if (message.type === "results" && message.requestId === requestRef.current) {
        if (message.page) pagingRef.current = false;
        dispatch({
          type: "results",
          requestId: message.requestId,
          icons: message.icons,
          offset: message.offset,
          deleteCount: message.deleteCount,
          total: message.total,
          pending: message.pending,
          failedCount: message.failedCount,
        });
      } else if (message.type === "status") {
        // Index warming is background work. Its status must never clear a
        // foreground error or finish a different request's loading transaction.
        setBackground({
          indexing: message.indexing,
          progress: message.total ? Math.min(1, message.loaded / message.total) : 0,
          failedCount: message.failedCount,
        });
      } else if (message.type === "error" && message.requestId === requestRef.current) {
        pagingRef.current = false;
        dispatch({ type: "error", requestId: message.requestId, error: { kind: "search" } });
      }
    };
    worker.onerror = () => {
      if (!active) return;
      active = false;
      worker.terminate();
      workerRef.current = null;
      pagingRef.current = false;
      dispatch({ type: "error", requestId: requestRef.current, error: { kind: "worker" } });
      setBackground((previous) => ({ ...previous, indexing: false }));
    };
    worker.postMessage({ type: "init", manifest });
    return () => {
      active = false;
      worker.terminate();
      workerRef.current = null;
    };
  }, [manifest, workerVersion]);

  useEffect(() => {
    if (!manifest) return;
    const requestId = requestRef.current;
    if (!workerRef.current) {
      dispatch({ type: "error", requestId, error: { kind: "worker" } });
      return;
    }
    const timer = setTimeout(
      () => workerRef.current?.postMessage({
        type: "search",
        requestId,
        query,
        prefix,
        favoritesOnly,
        favorites: favoriteKey ? favoriteKey.split("\u0000") : [],
        limit: PAGE_SIZE,
      }),
      query ? 100 : 0,
    );
    return () => clearTimeout(timer);
  }, [manifest, query, prefix, favoritesOnly, favoriteKey, workerVersion]);

  const prepare = useCallback((candidate: SearchSnapshot, status: "loading" | "error" | "ready") => {
    if (candidate.requestId !== requestRef.current) return;
    dispatch({ type: "prepared", candidate, status });
  }, []);

  const requestError = state.error?.kind === "preview" ? null : state.error;
  const retry = useCallback(() => {
    if (workerRef.current && (requestError?.kind === "indexes" ||
      (!requestError && background.failedCount > 0))) {
      if (requestError?.kind === "indexes") dispatch({ type: "retry" });
      workerRef.current.postMessage({ type: "retry" });
    } else {
      setWorkerVersion((value) => value + 1);
    }
  }, [requestError, background.failedCount]);
  const loadMore = useCallback(() => {
    const worker = workerRef.current;
    const current = state.committed;
    if (
      !worker || pagingRef.current || state.phase !== "ready" ||
      current.requestId !== requestRef.current || current.icons.length >= current.total
    ) return;
    pagingRef.current = true;
    dispatch({ type: "page", requestId: requestRef.current });
    worker.postMessage({
      type: "page",
      requestId: requestRef.current,
      offset: current.icons.length,
      limit: PAGE_SIZE,
    });
  }, [state.committed, state.phase]);

  const isTarget = state.selection.key === targetKey;
  // A usable SSR page needs no foreground feedback while its worker warms up.
  const warmingBootstrap = state.bootstrapping && state.committed.icons.length > 0 &&
    state.committed.key === targetKey && !state.candidate;
  const loading = !isTarget || (!warmingBootstrap &&
    (state.phase === "searching" || state.phase === "preparing"));
  const candidate = isTarget && state.candidate !== state.committed &&
    (state.phase === "preparing" || state.error?.kind === "preview")
    ? state.candidate : null;
  const error: SearchError | null = requestError ?? (background.failedCount
    ? { kind: "indexes", count: background.failedCount } : null);

  return {
    ...state.committed,
    targetKey,
    requestId: state.requestId,
    // Cache hits still acknowledge a collection/view change. Later background
    // updates to that committed request retain the normal anti-flash delay.
    immediateProgress: !state.bootstrapping && !state.selection.query &&
      state.committed.requestId !== state.requestId,
    candidate,
    prepare,
    loading,
    failed: isTarget && state.phase === "error" && state.error?.kind !== "preview",
    indexing: background.indexing,
    progress: background.progress,
    error,
    retry,
    loadMore,
    hasMore: isTarget && state.phase === "ready" && state.committed.icons.length < state.committed.total,
  };
}
