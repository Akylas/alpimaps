import { describe, expect, it } from 'vitest';
import { parseCoordinates, searchContent } from './searchContent';

const idle = { query: '', resultCount: 0, loading: false, didSearch: false, historyCount: 0 };

describe('searchContent', () => {
    it('shows the results as soon as there are some, even while it still looks', () => {
        expect(searchContent({ ...idle, query: 'aig', resultCount: 3, loading: true })).toBe('results');
    });
    it('shows the recent searches before anything is typed', () => {
        expect(searchContent({ ...idle, historyCount: 2 })).toBe('recent');
    });
    it('shows the hint when there is nothing recent either', () => {
        expect(searchContent(idle)).toBe('hint');
    });
    it('keeps the recent searches under a query too short to search', () => {
        expect(searchContent({ ...idle, query: 'ai', historyCount: 2 })).toBe('recent');
    });
    it('waits while the query is being searched', () => {
        expect(searchContent({ ...idle, query: 'aiguille', loading: true, historyCount: 2 })).toBe('searching');
        expect(searchContent({ ...idle, query: 'aiguille', historyCount: 2 })).toBe('searching');
    });
    it('says so when a search found nothing', () => {
        expect(searchContent({ ...idle, query: 'zzzz', didSearch: true, historyCount: 2 })).toBe('noResult');
    });
});

describe('parseCoordinates', () => {
    it('reads "lat, lon" as a GeoJSON [lon, lat] pair', () => {
        expect(parseCoordinates('45.5, 6.2')).toEqual([6.2, 45.5]);
        expect(parseCoordinates('45.5,6.2')).toEqual([6.2, 45.5]);
    });
    it('keeps the sign of a west or south point and accepts a geo: prefix', () => {
        expect(parseCoordinates(' geo:-33.87,-151.2 ')).toEqual([-151.2, -33.87]);
    });
    it('leaves a name that holds numbers to the search', () => {
        expect(parseCoordinates('12, rue des Alpes')).toBeNull();
        expect(parseCoordinates('45.5, 6.2 chamonix')).toBeNull();
    });
    it('refuses a pair that is no point on Earth and the null island', () => {
        expect(parseCoordinates('95, 6')).toBeNull();
        expect(parseCoordinates('45, 190')).toBeNull();
        expect(parseCoordinates('0, 0')).toBeNull();
    });
});
