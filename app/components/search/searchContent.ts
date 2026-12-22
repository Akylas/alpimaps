export type SearchContent = 'results' | 'recent' | 'hint' | 'searching' | 'noResult';

/** The shortest query that is searched: under it the screen keeps showing the recent searches. */
export const MIN_QUERY_LENGTH = 3;

/** What the body of the full-screen search shows. */
export function searchContent({
    didSearch,
    historyCount,
    loading,
    query,
    resultCount
}: {
    query: string;
    resultCount: number;
    loading: boolean;
    didSearch: boolean;
    historyCount: number;
}): SearchContent {
    if (resultCount > 0) {
        return 'results';
    }
    if (query.length >= MIN_QUERY_LENGTH) {
        return didSearch && !loading ? 'noResult' : 'searching';
    }
    return historyCount > 0 ? 'recent' : 'hint';
}

const COORDINATES = /^\s*(?:geo:)?\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/;

/** A typed "lat, lon" as a GeoJSON [lon, lat] point, null when the query is anything else or the null island. */
export function parseCoordinates(query: string): [number, number] | null {
    const match = COORDINATES.exec(query);
    if (!match) {
        return null;
    }
    const lat = parseFloat(match[1]);
    const lon = parseFloat(match[2]);
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180 || (lat === 0 && lon === 0)) {
        return null;
    }
    return [lon, lat];
}
