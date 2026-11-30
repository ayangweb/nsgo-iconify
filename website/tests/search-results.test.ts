import { describe, expect, it } from "vitest";
import { applySearchPatch, selectionPatch } from "../src/lib/search-results";
import type { IconRecord } from "../src/lib/types";

const icon = (name: string): IconRecord => ({
  id: `test:${name}`,
  prefix: "test",
  name,
  accessor: name,
  packageName: "test",
  label: "",
  terms: "",
  chunk: "/test.json",
});

describe("progressive search patches", () => {
  it("transfers only appended records and preserves all previous references", () => {
    const previous = Array.from({ length: 1800 }, (_, index) => index);
    const next = [...previous, ...Array.from({ length: 600 }, (_, index) => index + 1800)];
    const patch = selectionPatch(previous, next);
    expect(patch).toEqual({ offset: 1800, deleteCount: 0, indices: next.slice(1800) });
    const records = previous.map((index) => icon(String(index)));
    const merged = applySearchPatch(records, { ...patch, icons: patch.indices.map((index) => icon(String(index))) });
    expect(merged).toHaveLength(2400);
    expect(merged[0]).toBe(records[0]);
    expect(merged[1799]).toBe(records[1799]);
  });

  it("retains the entire list for a count-only refresh", () => {
    const patch = selectionPatch([1, 2, 3], [1, 2, 3]);
    expect(patch.indices).toEqual([]);
    expect(patch.deleteCount).toBe(0);
    const records = [icon("one"), icon("two"), icon("three")];
    expect(applySearchPatch(records, { ...patch, icons: [] })).toBe(records);
  });

  it("replaces a reordered middle span and shares existing records by identity", () => {
    const patch = selectionPatch([1, 2, 3, 4], [1, 3, 5, 2, 4]);
    expect(patch).toEqual({ offset: 1, deleteCount: 2, indices: [3, 5, 2] });
    const records = [icon("1"), icon("2"), icon("3"), icon("4")];
    const merged = applySearchPatch(records, { ...patch, icons: patch.indices.map((index) => icon(String(index))) });
    expect(merged.map((record) => record.name)).toEqual(["1", "3", "5", "2", "4"]);
    expect(merged[1]).toBe(records[2]);
    expect(merged[3]).toBe(records[1]);
    expect(merged[4]).toBe(records[3]);
  });

  it("prunes disappeared records when favorites are removed", () => {
    const records = [icon("1"), icon("2"), icon("3")];
    const patch = selectionPatch([1, 2, 3], [1, 3]);
    const merged = applySearchPatch(records, { ...patch, icons: [] });
    expect(merged).toEqual([records[0], records[2]]);
  });
});
