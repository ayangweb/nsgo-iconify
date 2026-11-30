import concepts from "../../scripts/semantic-concepts.json";

/** Curated concepts are search synonyms, not machine translations of proper names. */
export const semanticConcepts = concepts;

export function normalizeSearch(value: string): string {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase("en")
    .trim()
    .replace(/[\s_:/.-]+/g, " ");
}
