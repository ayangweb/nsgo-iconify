import {
  decodeIcon,
  type Collection,
  type Concept,
  type IconRecord,
  type IconTuple,
  type Manifest,
} from "./types";

export type SearchRequest = {
  query: string;
  prefix: string;
  favoritesOnly: boolean;
  favorites: string[];
  limit: number;
  offset?: number;
};

export type SearchResponse = { icons: IconRecord[]; total: number };
export type SearchSelection = { indices: number[]; total: number };

export function normalize(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .trim();
}

const compact = (value: string) =>
  normalize(value).replace(/[^\p{L}\p{N}]/gu, "");
const words = (value: string) =>
  normalize(value)
    .split(/[^\p{L}\p{N}]+/u)
    .flatMap((part) => part.match(/\p{Script=Han}+|[^\p{Script=Han}]+/gu) ?? [])
    .filter(Boolean);
export const POPULAR_COLLECTIONS = [
  "lucide",
  "tabler",
  "mdi",
  "heroicons",
  "ph",
  "ri",
];

/** Bounded Damerau–Levenshtein: a transposed letter is one typo. */
export function typoDistance(left: string, right: string, maximum = 2): number {
  if (left === right) return 0;
  if (Math.abs(left.length - right.length) > maximum) return maximum + 1;
  let previousPrevious: number[] = [];
  let previous = Array.from({ length: right.length + 1 }, (_, i) => i);
  for (let i = 1; i <= left.length; i++) {
    const current = [i];
    let minimum = i;
    for (let j = 1; j <= right.length; j++) {
      current[j] = Math.min(
        current[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1),
      );
      if (
        i > 1 &&
        j > 1 &&
        left[i - 1] === right[j - 2] &&
        left[i - 2] === right[j - 1]
      ) {
        current[j] = Math.min(current[j], previousPrevious[j - 2] + 1);
      }
      minimum = Math.min(minimum, current[j]);
    }
    if (minimum > maximum) return maximum + 1;
    previousPrevious = previous;
    previous = current;
  }
  return previous[right.length];
}

type Slice = { collection: Collection; offset: number; length: number };
type QueryPart = {
  token: string;
  names: Map<string, number>;
  concepts: number[];
  collections: Set<string>;
};

/** Compact tuples stay in the worker; full display records are decoded only for a result page. */
export class IconSearchIndex {
  private tuples: IconTuple[] = [];
  private slices: Slice[] = [];
  private postings = new Map<string, number[]>();
  private conceptPostings = new Map<number, number[]>();
  private loaded = new Set<string>();
  private vocabulary: string[] = [];
  private partCache = new Map<string, QueryPart>();
  private conceptTokens: string[][];
  private chineseKeywords: string[];
  private collectionOrder = new Map<string, number>();
  private ranking: (SearchSelection & { key: string }) | null = null;

  constructor(private manifest: Manifest) {
    this.conceptTokens = manifest.concepts.map((concept) =>
      this.tokensForConcept(concept),
    );
    this.chineseKeywords = [
      ...new Set(
        this.conceptTokens
          .flat()
          .filter((token) => /^\p{Script=Han}{2,}$/u.test(token)),
      ),
    ].sort((a, b) => b.length - a.length);
    [...manifest.collections]
      .sort((left, right) => {
        const leftPriority = POPULAR_COLLECTIONS.indexOf(left.prefix);
        const rightPriority = POPULAR_COLLECTIONS.indexOf(right.prefix);
        return (
          (leftPriority < 0 ? 999 : leftPriority) -
            (rightPriority < 0 ? 999 : rightPriority) ||
          left.prefix.localeCompare(right.prefix)
        );
      })
      .forEach((collection, index) =>
        this.collectionOrder.set(collection.prefix, index),
      );
  }

  private tokensForConcept(concept: Concept): string[] {
    return [
      ...new Set(
        [
          concept.label,
          ...concept.keywords.split(/[\s,，、;；|]+/),
          ...concept.english,
        ]
          .map(normalize)
          .filter(Boolean),
      ),
    ];
  }

  get size(): number {
    return this.tuples.length;
  }
  hasCollection(prefix: string): boolean {
    return this.loaded.has(prefix);
  }

  add(prefix: string, icons: IconTuple[]): void {
    if (this.loaded.has(prefix)) return;
    const collection = this.manifest.collections.find(
      (entry) => entry.prefix === prefix,
    );
    if (!collection) throw new Error(`Unknown icon collection: ${prefix}`);
    const offset = this.tuples.length;
    for (let localIndex = 0; localIndex < icons.length; localIndex++) {
      const tuple = icons[localIndex];
      const index = offset + localIndex;
      this.tuples.push(tuple);
      for (const token of new Set([
        ...words(tuple[0]),
        compact(tuple[0]),
        compact(tuple[1]),
      ])) {
        const list = this.postings.get(token);
        if (list) list.push(index);
        else {
          this.postings.set(token, [index]);
          this.vocabulary.push(token);
        }
      }
      for (const id of tuple[2]) {
        const list = this.conceptPostings.get(id);
        if (list) list.push(index);
        else this.conceptPostings.set(id, [index]);
      }
    }
    this.slices.push({ collection, offset, length: icons.length });
    this.loaded.add(prefix);
    this.partCache.clear();
    this.ranking = null;
  }

  private getSlice(index: number): Slice {
    let low = 0;
    let high = this.slices.length - 1;
    while (low <= high) {
      const middle = (low + high) >>> 1;
      const slice = this.slices[middle];
      if (index < slice.offset) high = middle - 1;
      else if (index >= slice.offset + slice.length) low = middle + 1;
      else return slice;
    }
    throw new Error("Search index is inconsistent.");
  }

  private parsePart(token: string): QueryPart {
    const cached = this.partCache.get(token);
    if (cached) return cached;
    const names = new Map<string, number>();
    const concepts: number[] = [];
    const collections = new Set<string>();
    const exactCollections = this.manifest.collections.filter(
      (collection) =>
        normalize(collection.prefix) === token ||
        normalize(collection.name) === token,
    );
    if (exactCollections.length) {
      const result = {
        token,
        names,
        concepts,
        collections: new Set(
          exactCollections.map((collection) => collection.prefix),
        ),
      };
      this.partCache.set(token, result);
      return result;
    }
    const isLatin = /^[a-z0-9]+$/.test(token);
    const singleLatin = isLatin && token.length === 1;
    if (this.postings.has(token)) names.set(token, 0);
    for (const candidate of this.vocabulary) {
      if (candidate === token) names.set(candidate, 0);
      else if (candidate.startsWith(token)) names.set(candidate, 1);
      else if (token.length > 2 && candidate.includes(token))
        names.set(candidate, 2);
      // Restrict approximate matching to similarly sized tokens; skip short noisy queries.
      else if (
        isLatin &&
        token.length >= 3 &&
        token.length <= 32 &&
        Math.abs(candidate.length - token.length) <= (token.length > 5 ? 2 : 1)
      ) {
        const distance = typoDistance(
          token,
          candidate,
          token.length > 5 ? 2 : 1,
        );
        if (distance <= (token.length > 5 ? 2 : 1))
          names.set(candidate, 3 + distance);
      }
    }
    // One letter should refine names, rather than expand to almost every semantic
    // synonym and collection containing that character. Exact prefixes returned above.
    if (!singleLatin) {
      this.conceptTokens.forEach((tokens, index) => {
        if (
          tokens.some(
            (keyword) =>
              keyword === token ||
              keyword.includes(token) ||
              (keyword.length >= 2 && token.includes(keyword)),
          )
        )
          concepts.push(index);
      });
      for (const collection of this.manifest.collections) {
        const haystack = normalize(`${collection.prefix} ${collection.name}`);
        if (
          haystack.includes(token) ||
          compact(haystack).includes(compact(token))
        )
          collections.add(collection.prefix);
      }
    }
    const result = { token, names, concepts, collections };
    this.partCache.set(token, result);
    return result;
  }

  private queryTokens(query: string): string[] {
    const normalizedQuery = normalize(query).replace(/\s+/g, " ");
    if (
      this.manifest.collections.some(
        (collection) =>
          normalize(collection.prefix) === normalizedQuery ||
          normalize(collection.name) === normalizedQuery,
      )
    )
      return [normalizedQuery];
    const tokens = normalizedQuery.split(/[\s:/]+/).flatMap((part) =>
      this.manifest.collections.some((collection) => collection.prefix === part)
        ? [part]
        : words(part),
    );
    return tokens.flatMap((token) => {
      if (!/^\p{Script=Han}+$/u.test(token)) return [token];
      // Greedy longest semantic segmentation turns 用户设置 into 用户 AND 设置.
      // Unknown text remains literal, so it cannot silently broaden a search.
      const parts: string[] = [];
      let remaining = token;
      while (remaining) {
        const match = this.chineseKeywords.find((keyword) =>
          remaining.startsWith(keyword),
        );
        if (match) {
          parts.push(match);
          remaining = remaining.slice(match.length);
        } else {
          parts.push(remaining);
          break;
        }
      }
      return parts;
    });
  }

  private candidates(part: QueryPart, prefix: string): Map<number, number> {
    const candidates = new Map<number, number>();
    const initialOnly = /^[a-z0-9]$/.test(part.token) && !part.collections.size;
    const put = (index: number, score: number) => {
      if (
        initialOnly &&
        this.tuples[index][0][0] !== part.token &&
        this.tuples[index][1][0].toLowerCase() !== part.token
      )
        return;
      if (prefix && this.getSlice(index).collection.prefix !== prefix) return;
      const previous = candidates.get(index);
      if (previous === undefined || score < previous)
        candidates.set(index, score);
    };
    for (const [token, quality] of part.names)
      for (const index of this.postings.get(token) ?? [])
        put(index, quality * 20);
    for (const concept of part.concepts)
      for (const index of this.conceptPostings.get(concept) ?? [])
        put(index, 18);
    for (const slice of this.slices) {
      if (
        part.collections.has(slice.collection.prefix) &&
        (!prefix || slice.collection.prefix === prefix)
      ) {
        for (
          let index = slice.offset;
          index < slice.offset + slice.length;
          index++
        )
          put(index, 26);
      }
    }
    return candidates;
  }

  /** Select compact tuple positions without decoding or cloning prior pages. */
  select(request: SearchRequest): SearchSelection {
    const prefix = request.prefix === "all" ? "" : request.prefix;
    const favorites = request.favoritesOnly ? new Set(request.favorites) : null;
    if (favorites && !favorites.size) return { indices: [], total: 0 };
    const tokens = this.queryTokens(request.query);
    const offset = Math.max(0, Math.floor(request.offset ?? 0));
    const pageSize = Math.max(1, Math.floor(request.limit));
    const requested = offset + pageSize;
    const rankingKey = JSON.stringify([
      request.query,
      prefix,
      favorites ? [...favorites].sort() : null,
    ]);
    const previous = this.ranking?.key === rankingKey ? this.ranking : null;
    if (
      previous &&
      (requested <= previous.indices.length ||
        previous.indices.length === previous.total)
    )
      return {
        indices: previous.indices.slice(offset, requested),
        total: previous.total,
      };
    // Cache only the active ranking. Grow geometrically so several consecutive
    // pages can reuse one scan; a new query or shard releases the old ranking.
    const limit = Math.max(requested, (previous?.indices.length ?? 0) * 2);
    let candidates: Map<number, number> | null = null;
    for (const token of tokens) {
      const next = this.candidates(this.parsePart(token), prefix);
      if (candidates === null) candidates = next;
      else {
        for (const [index, score] of candidates) {
          const nextScore = next.get(index);
          if (nextScore === undefined) candidates.delete(index);
          else candidates.set(index, score + nextScore);
        }
      }
      if (!candidates.size) return { indices: [], total: 0 };
    }
    const queryCompact = compact(request.query);
    const results: { index: number; score: number }[] = [];
    let total = 0;
    const compare = (
      left: { index: number; score: number },
      right: { index: number; score: number },
    ) =>
      left.score - right.score ||
      (this.collectionOrder.get(this.getSlice(left.index).collection.prefix) ??
        999) -
        (this.collectionOrder.get(
          this.getSlice(right.index).collection.prefix,
        ) ?? 999) ||
      this.tuples[left.index][0].localeCompare(this.tuples[right.index][0]);
    const keepResult = (candidate: { index: number; score: number }) => {
      // A bounded max-heap keeps broad queries from allocating/sorting 500k objects.
      if (results.length < limit) {
        results.push(candidate);
        let position = results.length - 1;
        while (position > 0) {
          const parent = (position - 1) >>> 1;
          if (compare(results[position], results[parent]) <= 0) break;
          [results[position], results[parent]] = [
            results[parent],
            results[position],
          ];
          position = parent;
        }
      } else if (compare(candidate, results[0]) < 0) {
        results[0] = candidate;
        let position = 0;
        while (position * 2 + 1 < results.length) {
          let child = position * 2 + 1;
          if (
            child + 1 < results.length &&
            compare(results[child + 1], results[child]) > 0
          )
            child++;
          if (compare(results[position], results[child]) >= 0) break;
          [results[position], results[child]] = [
            results[child],
            results[position],
          ];
          position = child;
        }
      }
    };
    const visit = (index: number, score: number) => {
      const tuple = this.tuples[index];
      const slice = this.getSlice(index);
      if (prefix && slice.collection.prefix !== prefix) return;
      if (favorites && !favorites.has(`${slice.collection.prefix}:${tuple[0]}`))
        return;
      total++;
      if (tokens.length) {
        // Generated names are lowercase ASCII/hyphens, accessors ASCII/underscores.
        // Avoid Unicode normalization and camel-case splitting for every candidate.
        const name = tuple[0].replaceAll("-", "");
        if (
          name === queryCompact ||
          tuple[1].toLowerCase().replaceAll("_", "") === queryCompact
        )
          score -= 150;
        else if (name.startsWith(queryCompact)) score -= 60;
        else if (name.includes(queryCompact)) score -= 35;
        score += Math.min(tuple[0].length / 100, 1);
        keepResult({ index, score });
      } else if (results.length < limit) results.push({ index, score: 0 });
    };
    if (candidates)
      for (const [index, score] of candidates) visit(index, score);
    else {
      const slices = [...this.slices].sort(
        (left, right) =>
          (this.collectionOrder.get(left.collection.prefix) ?? 999) -
          (this.collectionOrder.get(right.collection.prefix) ?? 999),
      );
      for (const slice of slices) {
        if (prefix && slice.collection.prefix !== prefix) continue;
        if (!favorites) {
          total += slice.length;
          for (
            let index = slice.offset;
            index < slice.offset + slice.length && results.length < limit;
            index++
          )
            results.push({ index, score: 0 });
          continue;
        }
        for (
          let index = slice.offset;
          index < slice.offset + slice.length;
          index++
        )
          visit(index, 0);
      }
    }
    if (tokens.length) results.sort(compare);
    const indices = results.map(({ index }) => index);
    this.ranking = { key: rankingKey, indices, total };
    return { total, indices: indices.slice(offset, requested) };
  }

  decode(indices: number[]): IconRecord[] {
    return indices.map((index) =>
      decodeIcon(
        this.tuples[index],
        this.getSlice(index).collection,
        this.manifest.concepts,
      ),
    );
  }

  search(request: SearchRequest): SearchResponse {
    const selection = this.select(request);
    return { total: selection.total, icons: this.decode(selection.indices) };
  }
}

/** Accent-free literal name ranges, shared by card and detail highlights. */
export function highlightParts(
  value: string,
  query: string,
): { text: string; match: boolean }[] {
  const tokens = [
    ...new Set([
      ...words(query),
      ...(value.match(/\p{Script=Han}{2,}/gu) ?? []).filter((token) =>
        query.includes(token),
      ),
    ]),
  ].filter((token) => token.length > 1);
  if (!tokens.length) return [{ text: value, match: false }];
  const escaped = tokens.map((token) =>
    token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  );
  const expression = new RegExp(`(${escaped.join("|")})`, "gi");
  return value
    .split(expression)
    .filter(Boolean)
    .map((text) => ({
      text,
      match: tokens.some((token) => token === text.toLowerCase()),
    }));
}
