import { describe, expect, it } from "vitest";
import {
  createSearchState,
  searchStateReducer as reduce,
  type SearchAction,
  type SearchSelection,
  type SearchState,
} from "../src/lib/icon-search-state";
import type { IconRecord } from "../src/lib/types";

function icon(name: string): IconRecord {
  return {
    id: `test:${name}`, prefix: "test", name, accessor: name,
    packageName: "test", label: "", terms: "", chunk: "/test.json",
  };
}

function selection(key: string): SearchSelection {
  return { key, query: key, prefix: "", favoritesOnly: false };
}

function start(state: SearchState, key: string, requestId: number): SearchState {
  return reduce(state, { type: "start", requestId, selection: selection(key) });
}

function results(requestId: number, icons: IconRecord[], extra: Partial<Extract<SearchAction, { type: "results" }>> = {}): SearchAction {
  return {
    type: "results", requestId, offset: 0, deleteCount: 0, icons,
    total: icons.length, pending: false, failedCount: 0, ...extra,
  };
}

const bootstrap = () => createSearchState(selection("A"), { icons: [icon("initial")], total: 50 });

describe("transactional search state", () => {
  it("copies only initial icon data without overriding the normalized selection", () => {
    const initial = {
      icons: [icon("initial")],
      total: 50,
      prefix: "unvalidated-prefix",
      query: "unvalidated-query",
      svgChunks: { "/test": { "test:initial": "<svg/>" } },
    };
    const state = createSearchState(selection("normalized"), initial);
    expect(state.committed).toEqual({
      ...selection("normalized"),
      icons: initial.icons,
      total: 50,
      requestId: 0,
      pending: false,
    });
    expect(state.committed).not.toHaveProperty("svgChunks");
  });

  it("retains the displayed list and count until matching SVGs are ready", () => {
    const initial = bootstrap();
    const searching = start(initial, "B", 1);
    expect(searching.committed).toBe(initial.committed);
    expect(searching.phase).toBe("searching");
    const preparing = reduce(searching, results(1, [icon("next")], { total: 10 }));
    expect(preparing.committed).toBe(initial.committed);
    expect(preparing.candidate).toMatchObject({ key: "B", total: 10 });
    expect(preparing.phase).toBe("preparing");
    expect(reduce(preparing, { type: "prepared", candidate: preparing.candidate!, status: "loading" })).toBe(preparing);
    const ready = reduce(preparing, { type: "prepared", candidate: preparing.candidate!, status: "ready" });
    expect(ready.committed).toBe(preparing.candidate);
    expect(ready.phase).toBe("ready");
    expect(ready.error).toBeNull();
    expect(reduce(ready, { type: "prepared", candidate: ready.candidate!, status: "ready" })).toBe(ready);
  });

  it("keeps bootstrap content through the worker's empty pending reply", () => {
    const searching = start(bootstrap(), "A", 1);
    expect(reduce(searching, results(1, [], { pending: true }))).toBe(searching);
    const empty = reduce(searching, results(1, []));
    expect(empty.candidate?.icons).toEqual([]);
    expect(empty.phase).toBe("preparing");
    const ready = reduce(empty, { type: "prepared", candidate: empty.candidate!, status: "ready" });
    expect(ready.committed.icons).toEqual([]);
    expect(ready.committed.total).toBe(0);
  });

  it("warms the bootstrap only until the first commit", () => {
    const searching = start(bootstrap(), "A", 1);
    expect(searching.bootstrapping).toBe(true);
    const preparing = reduce(searching, results(1, [icon("first")]));
    expect(preparing.bootstrapping).toBe(true);
    const ready = reduce(preparing, { type: "prepared", candidate: preparing.candidate!, status: "ready" });
    expect(ready.bootstrapping).toBe(false);
    expect(start(ready, "A", 2).bootstrapping).toBe(false);
  });

  it("treats an explicit retry during bootstrap warming as foreground work", () => {
    const searching = start(bootstrap(), "A", 1);
    const retrying = reduce(searching, { type: "retry" });
    expect(retrying.bootstrapping).toBe(false);
    expect(retrying.committed).toBe(searching.committed);
    expect(retrying.phase).toBe("searching");
    expect(reduce(retrying, { type: "retry" })).toBe(retrying);
  });

  it("does not mistake returning to an uncommitted bootstrap for initial warming", () => {
    const initial = start(bootstrap(), "A", 1);
    const away = start(initial, "B", 2);
    expect(away.bootstrapping).toBe(false);
    const failed = reduce(away, { type: "error", requestId: 2, error: { kind: "search" } });
    const returning = start(failed, "A", 3);
    expect(returning.committed.requestId).toBe(0);
    expect(returning.bootstrapping).toBe(false);
    const pending = reduce(returning, results(3, [], { pending: true }));
    expect(pending.candidate).not.toBeNull();
    expect(pending.committed).toBe(initial.committed);
    expect(pending.phase).toBe("searching");
  });

  it("rejects stale generations even when returning A → B → A", () => {
    const initial = start(bootstrap(), "A", 1);
    const a = reduce(initial, results(1, [icon("a")]));
    const b = start(a, "B", 2);
    const latest = start(b, "A", 3);
    expect(reduce(latest, results(1, [icon("old-a")]))).toBe(latest);
    expect(reduce(latest, results(2, [icon("old-b")]))).toBe(latest);
    expect(reduce(latest, { type: "prepared", candidate: a.candidate!, status: "ready" })).toBe(latest);
    expect(reduce(latest, { type: "error", requestId: 2, error: { kind: "search" } })).toBe(latest);
    expect(reduce(latest, { type: "start", requestId: 1, selection: selection("A") })).toBe(latest);
  });

  it("ignores an older SVG preparation inside the same request", () => {
    const first = reduce(start(bootstrap(), "B", 1), results(1, [icon("one")]));
    const second = reduce(first, results(1, [icon("two")], { offset: 1, total: 2 }));
    expect(second.candidate?.icons.map((item) => item.name)).toEqual(["one", "two"]);
    expect(reduce(second, { type: "prepared", candidate: first.candidate!, status: "ready" })).toBe(second);
    expect(second.committed).toBe(first.committed);
    const ready = reduce(second, { type: "prepared", candidate: second.candidate!, status: "ready" });
    expect(ready.committed.icons).toHaveLength(2);
  });

  it("preserves candidate and committed identities for repeated and count-only replies", () => {
    const first = reduce(start(bootstrap(), "B", 1), results(1, [icon("one")]));
    const same = results(1, [], { offset: 1, total: 1 });
    expect(reduce(first, same)).toBe(first);
    const ready = reduce(first, { type: "prepared", candidate: first.candidate!, status: "ready" });
    expect(reduce(ready, same)).toBe(ready);
    const identical = reduce(ready, results(1, [icon("one")], { deleteCount: 1 }));
    expect(identical).toBe(ready);
    const counted = reduce(ready, results(1, [], { offset: 1, total: 40 }));
    expect(counted.candidate?.icons).toBe(ready.committed.icons);
    expect(counted.committed.total).toBe(1);
    expect(counted.candidate?.total).toBe(40);
  });

  it("retains content on SVG errors and allows retry to prepare it again", () => {
    const preparing = reduce(start(bootstrap(), "B", 1), results(1, [icon("one")]));
    const failed = reduce(preparing, { type: "prepared", candidate: preparing.candidate!, status: "error" });
    expect(failed.committed).toBe(preparing.committed);
    expect(failed.error).toEqual({ kind: "preview" });
    expect(reduce(failed, { type: "prepared", candidate: failed.candidate!, status: "error" })).toBe(failed);
    const loading = reduce(failed, { type: "prepared", candidate: failed.candidate!, status: "loading" });
    expect(loading.phase).toBe("preparing");
    expect(loading.error).toBeNull();
    const retried = reduce(failed, { type: "retry" });
    expect(retried).toMatchObject({ error: null, phase: "searching" });
    expect(retried.candidate).toBe(failed.candidate);
    expect(retried.committed).toBe(failed.committed);
    expect(reduce(retried, { type: "retry" })).toBe(retried);
  });

  it("retains the worker's splice baseline when retrying a partial result", () => {
    const records = Array.from({ length: 600 }, (_, index) => icon(String(index)));
    const partial = reduce(start(bootstrap(), "B", 1), results(1, records, {
      pending: true,
      total: 600,
    }));
    const ready = reduce(partial, { type: "prepared", candidate: partial.candidate!, status: "ready" });
    const failed = reduce(ready, {
      type: "error", requestId: 1, error: { kind: "indexes", count: 1 },
    });
    const retrying = reduce(failed, { type: "retry" });
    expect(retrying.candidate).toBe(ready.candidate);
    expect(retrying.committed).toBe(ready.committed);
    const appended = reduce(retrying, results(1, [icon("600")], {
      offset: 600,
      total: 601,
      pending: false,
    }));
    expect(appended.candidate?.icons).toHaveLength(601);
    expect(appended.candidate?.icons[0]).toBe(records[0]);
    expect(appended.candidate?.icons[599]).toBe(records[599]);
    expect(appended.candidate?.icons[600].name).toBe("600");
    expect(appended.committed).toBe(ready.committed);
    const committed = reduce(appended, {
      type: "prepared", candidate: appended.candidate!, status: "ready",
    });
    expect(committed.committed.icons).toHaveLength(601);
  });

  it("waits for a scoped collection index before preparing or committing partial results", () => {
    const initial = start(bootstrap(), "B", 1);
    const scoped = { ...initial, selection: { ...initial.selection, prefix: "test" } };
    const partial = reduce(scoped, results(1, [icon("one")], { pending: true }));
    expect(partial.phase).toBe("searching");
    expect(partial.candidate?.icons).toHaveLength(1);
    expect(partial.committed).toBe(scoped.committed);
    for (const status of ["loading", "error", "ready"] as const) {
      expect(reduce(partial, { type: "prepared", candidate: partial.candidate!, status })).toBe(partial);
    }
    const complete = reduce(partial, results(1, [], { offset: 1, total: 1, pending: false }));
    expect(complete.phase).toBe("preparing");
    const ready = reduce(complete, { type: "prepared", candidate: complete.candidate!, status: "ready" });
    expect(ready.phase).toBe("ready");
    expect(ready.committed.icons[0].name).toBe("one");
  });

  it("rejects late SVG readiness while retrying a retained failed candidate", () => {
    const preparing = reduce(start(bootstrap(), "B", 1), results(1, [icon("one")]));
    const failed = reduce(preparing, {
      type: "error", requestId: 1, error: { kind: "indexes", count: 1 },
    });
    const retrying = reduce(failed, { type: "retry" });
    expect(retrying.candidate).toBe(preparing.candidate);
    expect(reduce(retrying, {
      type: "prepared", candidate: preparing.candidate!, status: "ready",
    })).toBe(retrying);
    expect(retrying.committed).toBe(preparing.committed);
    const refreshed = reduce(retrying, results(1, [], { offset: 1, total: 1 }));
    expect(refreshed.phase).toBe("preparing");
    expect(reduce(refreshed, {
      type: "prepared", candidate: refreshed.candidate!, status: "ready",
    }).phase).toBe("ready");
  });

  it("blocks foreground index errors without making unrelated background failures fatal", () => {
    const initial = start(bootstrap(), "B", 1);
    const broad = reduce(initial, results(1, [icon("found")], { failedCount: 2 }));
    expect(broad.phase).toBe("preparing");
    const scoped = reduce({ ...initial, selection: { ...initial.selection, prefix: "test" } },
      results(1, [icon("partial")], { failedCount: 2 }));
    expect(scoped.phase).toBe("error");
    expect(scoped.error).toEqual({ kind: "indexes", count: 2 });
    expect(reduce(scoped, { type: "prepared", candidate: scoped.candidate!, status: "ready" })).toBe(scoped);
    const empty = reduce(initial, results(1, [], { failedCount: 2 }));
    expect(empty.error).toEqual({ kind: "indexes", count: 2 });
    const bootstrapFailure = reduce(start(bootstrap(), "A", 1), results(1, [], { failedCount: 1, pending: true }));
    expect(bootstrapFailure.error).toEqual({ kind: "indexes", count: 1 });
  });

  it("clears failed request state on a new selection and keeps errors idempotent", () => {
    const initial = start(bootstrap(), "B", 1);
    const error: SearchAction = { type: "error", requestId: 1, error: { kind: "worker" } };
    const failed = reduce(initial, error);
    expect(reduce(failed, error)).toBe(failed);
    const next = start(failed, "C", 2);
    expect(next).toMatchObject({ candidate: null, error: null, phase: "searching" });
    expect(next.committed).toBe(failed.committed);
    expect(start(next, "C", 2)).toBe(next);
  });

  it("pages without removing existing rows and ignores stale page requests", () => {
    const preparing = reduce(start(bootstrap(), "B", 1), results(1, [icon("one")]));
    const ready = reduce(preparing, { type: "prepared", candidate: preparing.candidate!, status: "ready" });
    expect(reduce(ready, { type: "page", requestId: 0 })).toBe(ready);
    const paging = reduce(ready, { type: "page", requestId: 1 });
    expect(paging.phase).toBe("searching");
    expect(paging.committed).toBe(ready.committed);
    expect(paging.candidate).toBe(ready.candidate);
    expect(reduce(paging, { type: "page", requestId: 1 })).toBe(paging);
    const appended = reduce(paging, results(1, [icon("two")], { offset: 1, total: 2 }));
    expect(appended.committed).toBe(ready.committed);
    expect(appended.candidate?.icons).toHaveLength(2);
  });
});
