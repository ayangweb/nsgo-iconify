import type { IconRecord } from "./types";

export type SearchResultPatch = {
  offset: number;
  deleteCount: number;
  icons: IconRecord[];
};

/** Tuple positions stay stable when another collection is indexed. */
export function selectionPatch(previous: number[], next: number[]) {
  let offset = 0;
  while (
    offset < previous.length &&
    offset < next.length &&
    previous[offset] === next[offset]
  )
    offset++;
  let previousEnd = previous.length;
  let nextEnd = next.length;
  while (
    previousEnd > offset &&
    nextEnd > offset &&
    previous[previousEnd - 1] === next[nextEnd - 1]
  ) {
    previousEnd--;
    nextEnd--;
  }
  return {
    offset,
    deleteCount: previousEnd - offset,
    indices: next.slice(offset, nextEnd),
  };
}

/** Keep immutable display records shared across progressive refreshes. */
export function applySearchPatch(
  previous: IconRecord[],
  patch: SearchResultPatch,
): IconRecord[] {
  if (!patch.deleteCount && !patch.icons.length) return previous;
  const reusable = new Map(
    previous
      .slice(patch.offset, patch.offset + patch.deleteCount)
      .map((icon) => [icon.id, icon]),
  );
  return [
    ...previous.slice(0, patch.offset),
    ...patch.icons.map((icon) => reusable.get(icon.id) ?? icon),
    ...previous.slice(patch.offset + patch.deleteCount),
  ];
}
