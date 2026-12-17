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
