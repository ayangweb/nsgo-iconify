export interface SemanticConcept {
  label: string;
  keywords: string;
  english: string[];
}

export type Concept = SemanticConcept;

export interface Collection {
  prefix: string;
  name: string;
  count: number;
  category: string;
  license: { title: string; spdx?: string; url?: string };
  author: { name: string; url?: string };
  palette: boolean;
  subset: boolean;
  packageName: string;
  samples: string[];
  index: string;
  svgChunks: string[];
  licenseText: string;
  licenseTerms?: string;
  attribution: string;
  source: {
    repository: string;
    commit: string;
    sourceUrl: string;
    sha256: string;
  };
}

export interface Manifest {
  version: string;
  totalIcons: number;
  addedIcons?: AddedIcon[];
  collections: Collection[];
  searchShards: string[];
  concepts: SemanticConcept[];
}

/** Small, directly added SVG resources that do not need a pack export. */
export interface AddedIcon {
  prefix: string;
  name: string;
  accessor: string;
  conceptIds?: number[];
}

/** Compact wire representation, expanded only for the visible search results. */
export type IconTuple = [
  name: string,
  accessor: string,
  conceptIds: number[],
  chunkIndexOrSvgUrl: number | string,
];
export interface SearchShard {
  prefix: string;
  icons: IconTuple[];
}

export interface IconRecord {
  id: string;
  prefix: string;
  name: string;
  accessor: string;
  packageName: string;
  label: string;
  terms: string;
  chunk: string;
}

/** The small, already rendered first page shared by SSR and hydration. */
export interface ExplorerBootstrap {
  query: string;
  prefix: string;
  view: "all" | "favorites";
  searchType: "icons" | "collections";
  icons: IconRecord[];
  total: number;
  svgChunks: Record<string, Record<string, string>>;
}

export type CodeFormat = "go" | "tsx" | "svg";

export function decodeIcon(
  tuple: IconTuple,
  collection: Collection,
  concepts: SemanticConcept[],
): IconRecord {
  const matched = tuple[2].map((id) => concepts[id]).filter(Boolean);
  return {
    id: `${collection.prefix}:${tuple[0]}`,
    prefix: collection.prefix,
    name: tuple[0],
    accessor: tuple[1],
    packageName: collection.packageName,
    label: matched
      .slice(0, 3)
      .map((concept) => concept.label)
      .join(" · "),
    terms: matched
      .map(
        (concept) =>
          `${concept.label} ${concept.keywords} ${concept.english.join(" ")}`,
      )
      .join(" "),
    chunk:
      typeof tuple[3] === "string"
        ? tuple[3]
        : collection.svgChunks[tuple[3]],
  };
}

/** Resolve a directly added icon without loading its collection search index. */
export function decodeAddedIcon(
  id: string,
  manifest: Manifest,
): IconRecord | undefined {
  const separator = id.indexOf(":");
  if (separator <= 0 || separator === id.length - 1) return undefined;

  const prefix = id.slice(0, separator);
  const name = id.slice(separator + 1);
  const icon = manifest.addedIcons?.find(
    (candidate) => candidate.prefix === prefix && candidate.name === name,
  );
  const collection = manifest.collections.find(
    (candidate) => candidate.prefix === prefix,
  );
  if (!icon || !collection) return undefined;

  return decodeIcon(
    [
      icon.name,
      icon.accessor,
      icon.conceptIds ?? [],
      `/icons/${encodeURIComponent(icon.prefix)}/${encodeURIComponent(icon.name)}.svg`,
    ],
    collection,
    manifest.concepts,
  );
}
