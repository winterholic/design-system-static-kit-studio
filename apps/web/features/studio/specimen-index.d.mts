export type SpecimenIndex = {schemaVersion: string; rulesRevision: string; items: Record<string, {src: string; w: number; h: number; display: string}>; unsupported: Record<string, {status: string; reason: string}>};
export type SpecimenState = {state: 'ready'; src: string; w: number; h: number; display: string} | {state: 'contextual'; reason: string} | {state: 'missing'};
export const partRef: (type: string) => string;
export const baseComponentRef: (value: string) => string;
export const familyRef: (value: string) => string;
export function buildSpecimenIndex(manifest: {schemaVersion: string; rulesRevision: string; items: any[]}): SpecimenIndex;
export function specimenState(index: SpecimenIndex | null | undefined, ref: string): SpecimenState;
export const P1_STATUS: Readonly<Record<string, {ready: boolean; owner: string}>>;
