import { searchResultKind } from '~/utils/searchRank';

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

/** the stops of a name are found on each side of a street, and by more than one source */
const SAME_STOP_METERS = 100;
const SAME_PLACE_METERS = 10;
const METERS_PER_DEGREE = 111320;

interface ComparableResult {
    title?: string;
    properties?: Record<string, any>;
    geometry: { coordinates: number[] };
}

/** Whether two search results are one place: the same name, close together (a stop's platforms are not as close as one spot). */
export function isSameResult(first: ComparableResult, second: ComparableResult): boolean {
    if (!first.title || !second.title || first.title.localeCompare(second.title, undefined, { sensitivity: 'base' }) !== 0) {
        return false;
    }
    const [firstLon, firstLat] = first.geometry.coordinates;
    const [secondLon, secondLat] = second.geometry.coordinates;
    const northMeters = (firstLat - secondLat) * METERS_PER_DEGREE;
    const eastMeters = (firstLon - secondLon) * METERS_PER_DEGREE * Math.cos(((firstLat + secondLat) / 2) * (Math.PI / 180));
    const isStop = [first, second].every((result) => ['station', 'transit'].includes(searchResultKind(result.properties)));
    return Math.hypot(northMeters, eastMeters) <= (isStop ? SAME_STOP_METERS : SAME_PLACE_METERS);
}
