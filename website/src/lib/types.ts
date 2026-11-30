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
  collections: Collection[];
  searchShards: string[];
  concepts: SemanticConcept[];
}

/** Compact wire representation, expanded only for the visible search results. */
export type IconTuple = [
  name: string,
  accessor: string,
  conceptIds: number[],
  chunkIndex: number,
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
    chunk: collection.svgChunks[tuple[3]],
  };
}
