export type PillMode = 'locating' | 'following';

/** What the status pill beside the locate capsule says: the fix is awaited, or watching just started. */
export function pillMode(querying: boolean, watching: boolean, settled: boolean): PillMode | null {
    if (querying) {
        return 'locating';
    }
    return watching && !settled ? 'following' : null;
}

export function accuracyText(accuracy: number | null | undefined, formatMeters = (meters: number) => `${Math.round(meters)} m`): string {
    return accuracy ? `±${formatMeters(accuracy)}` : '';
}
