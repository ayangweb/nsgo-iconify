"use client";

import { useCallback, useSyncExternalStore } from "react";

export const FAVORITES_KEY = "nsgo-iconify:favorites:v1";
const validId = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[a-z0-9][a-z0-9-]*:[a-z0-9][a-z0-9-]*$/.test(value);

export function parseFavorites(raw: string | null): Set<string> {
  if (!raw) return new Set();
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error("Invalid favorites");
  return new Set(parsed.filter(validId).slice(0, 50_000));
}

type FavoritesSnapshot = {
  favorites: Set<string>;
  ready: boolean;
  error: string | null;
};
const serverSnapshot: FavoritesSnapshot = {
  favorites: new Set(),
  ready: false,
  error: null,
};
let snapshot = serverSnapshot;
let cachedRaw: string | null | undefined;
const listeners = new Set<() => void>();

function getSnapshot(): FavoritesSnapshot {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (snapshot.ready && raw === cachedRaw) return snapshot;
    cachedRaw = raw;
    snapshot = { favorites: parseFavorites(raw), ready: true, error: null };
  } catch {
    const message = "无法读取本地收藏。你仍可在当前页面收藏图标。";
    if (!snapshot.ready || snapshot.error !== message)
      snapshot = { favorites: snapshot.favorites, ready: true, error: message };
  }
  return snapshot;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === FAVORITES_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useFavorites() {
  const current = useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => serverSnapshot,
  );
  const toggle = useCallback((id: string) => {
    if (!validId(id)) return;
    const next = new Set(getSnapshot().favorites);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    try {
      const raw = JSON.stringify([...next]);
      localStorage.setItem(FAVORITES_KEY, raw);
      cachedRaw = raw;
      snapshot = { favorites: next, ready: true, error: null };
    } catch {
      snapshot = {
        favorites: next,
        ready: true,
        error: "本地存储不可用，当前收藏将在关闭页面后丢失。",
      };
    }
    for (const listener of listeners) listener();
  }, []);
  return { ...current, toggle };
}
