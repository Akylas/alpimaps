import { describe, expect, it } from 'vitest';
import { searchContent } from './searchContent';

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
