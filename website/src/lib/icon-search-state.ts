import { applySearchPatch } from "./search-results";
import type { IconRecord } from "./types";

export interface SearchSelection {
  key: string;
  query: string;
  prefix: string;
  favoritesOnly: boolean;
}

export interface SearchSnapshot extends SearchSelection {
  requestId: number;
  icons: IconRecord[];
  total: number;
  pending: boolean;
}

export type SearchError =
  | { kind: "indexes"; count: number }
  | { kind: "worker" }
  | { kind: "search" }
  | { kind: "preview" };

export interface SearchState {
  requestId: number;
  selection: SearchSelection;
  bootstrapping: boolean;
  committed: SearchSnapshot;
  candidate: SearchSnapshot | null;
  phase: "searching" | "preparing" | "ready" | "error";
  error: SearchError | null;
}

export type SearchAction =
  | { type: "start"; requestId: number; selection: SearchSelection }
  | {
      type: "results";
      requestId: number;
      offset: number;
      deleteCount: number;
      icons: IconRecord[];
      total: number;
      pending: boolean;
      failedCount: number;
    }
  | {
      type: "prepared";
      candidate: SearchSnapshot;
      status: "loading" | "error" | "ready";
    }
  | { type: "error"; requestId: number; error: Exclude<SearchError, { kind: "preview" }> }
  | { type: "retry" }
  | { type: "page"; requestId: number };

export function createSearchState(
  selection: SearchSelection,
  initial: { icons: IconRecord[]; total: number },
): SearchState {
  return {
    requestId: 0,
    selection,
    bootstrapping: initial.icons.length > 0,
    committed: {
      ...selection,
      icons: initial.icons,
      total: initial.total,
      requestId: 0,
      pending: false,
    },
    candidate: null,
    phase: "searching",
    error: null,
  };
}

function sameSelection(left: SearchSelection, right: SearchSelection): boolean {
  return left.key === right.key && left.query === right.query &&
    left.prefix === right.prefix && left.favoritesOnly === right.favoritesOnly;
}

function sameError(left: SearchError | null, right: SearchError | null): boolean {
  return left === right || !!left && !!right && left.kind === right.kind &&
    (left.kind !== "indexes" || right.kind === "indexes" && left.count === right.count);
}

/** New results remain private until their visible SVGs have finished loading. */
export function searchStateReducer(state: SearchState, action: SearchAction): SearchState {
  switch (action.type) {
    case "start": {
      if (action.requestId < state.requestId) return state;
      if (action.requestId === state.requestId && sameSelection(action.selection, state.selection) &&
        !state.candidate && state.phase === "searching" && !state.error) return state;
      return {
        ...state,
        requestId: action.requestId,
        selection: action.selection,
        bootstrapping: state.bootstrapping && sameSelection(action.selection, state.selection),
        candidate: null,
        phase: "searching",
        error: null,
      };
    }
    case "results": {
      if (action.requestId !== state.requestId) return state;
      const previous = state.candidate?.requestId === action.requestId ? state.candidate : null;
      const previousIcons = previous?.icons ?? [];
      const merged = applySearchPatch(previousIcons, action);
      const icons = merged.length === previousIcons.length &&
        merged.every((icon, index) => icon === previousIcons[index])
        ? previousIcons
        : merged;
      // A worker initially knows no collections. Keep the server's real first
      // page while its matching index is being read, including total/count.
      if (state.bootstrapping && !previous && !icons.length && action.pending && !action.failedCount &&
        state.committed.requestId === 0 && state.committed.key === state.selection.key &&
        state.committed.icons.length) return state;
      const candidate = previous && previous.icons === icons &&
        previous.total === action.total && previous.pending === action.pending
        ? previous
        : {
            ...state.selection,
            requestId: action.requestId,
            icons,
            total: action.total,
            pending: action.pending,
          };
      const error: SearchError | null = action.failedCount > 0 &&
        (!!state.selection.prefix || !icons.length)
        ? { kind: "indexes", count: action.failedCount }
        : null;
      const phase = error ? "error" : state.selection.prefix && action.pending ? "searching" :
        candidate === state.committed ? "ready" :
        icons.length || !action.pending ? "preparing" : "searching";
      if (candidate === state.candidate && phase === state.phase && sameError(error, state.error))
        return state;
      return { ...state, candidate, phase, error, bootstrapping: state.bootstrapping && !error };
    }
    case "prepared": {
      if (action.candidate !== state.candidate || action.candidate.requestId !== state.requestId ||
        action.candidate === state.committed ||
        state.phase !== "preparing" && !(state.phase === "error" && state.error?.kind === "preview") ||
        state.error && state.error.kind !== "preview")
        return state;
      if (action.status === "ready") {
        return { ...state, committed: action.candidate, phase: "ready", error: null, bootstrapping: false };
      }
      const phase = action.status === "error" ? "error" : "preparing";
      const error: SearchError | null = action.status === "error" ? { kind: "preview" } : null;
      if (phase === state.phase && sameError(error, state.error)) return state;
      return { ...state, phase, error, bootstrapping: state.bootstrapping && !error };
    }
    case "error": {
      if (action.requestId !== state.requestId ||
        state.phase === "error" && sameError(state.error, action.error)) return state;
      return { ...state, phase: "error", error: action.error, bootstrapping: false };
    }
    case "retry":
      // The same worker continues emitting splices relative to its last list.
      // Keep that candidate baseline until a fresh request explicitly starts.
      return state.phase === "searching" && !state.error && !state.bootstrapping
        ? state
        : { ...state, phase: "searching", error: null, bootstrapping: false };
    case "page":
      return action.requestId !== state.requestId || state.phase === "searching"
        ? state
        : { ...state, phase: "searching" };
  }
}
