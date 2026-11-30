import type { SemanticConcept, Manifest } from '../src/lib/types';
export function validateSvg(svg: string, id?: string): string;
export function parseAccessor(source: string, expectedName: string): { id: string; packageName: string; accessor: string; svg: string };
export function conceptIds(name: string, concepts: SemanticConcept[]): number[];
export function exportData(options?: { repository?: string; output?: string }): Promise<Manifest>;
