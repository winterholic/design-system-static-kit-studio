export type WarningInput = {code?: string; path?: string; message?: string; hint?: string; severity?: string; rule?: string; fix?: string};
export type VisibleWarning = {code: string | null; path: string | null; message: string; hint: string | null; rule: string | null; severity: string; from: string[]};
export function visibleWarnings(sources: {from?: string; items?: readonly WarningInput[] | null}[]): VisibleWarning[];
