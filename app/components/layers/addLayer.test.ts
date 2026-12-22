import { describe, expect, it } from 'vitest';
import { categorySubtitle, filterChoices, type SourceChoice } from './addLayer';

function choice(id: string, subtitle = ''): SourceChoice {
    return { id, title: id, subtitle, provider: { id } };
}

describe('categorySubtitle', () => {
    it('says the categories of a provider, one line', () => {
        expect(categorySubtitle('europe,topo')).toBe('europe · topo');
        expect(categorySubtitle('france')).toBe('france');
    });

    it('is empty for a provider without categories', () => {
        expect(categorySubtitle(undefined)).toBe('');
        expect(categorySubtitle('')).toBe('');
    });
});

describe('filterChoices', () => {
    const choices = [choice('IGN Plan', 'france · topo'), choice('OpenStreetMap', 'world'), choice('OpenTopoMap', 'world · topo')];

    it('keeps every source for an empty search', () => {
        expect(filterChoices(choices, '')).toHaveLength(3);
        expect(filterChoices(choices, '   ')).toHaveLength(3);
    });

    it('matches the name or the categories, whatever the case', () => {
        expect(filterChoices(choices, 'opentopo').map((item) => item.id)).toEqual(['OpenTopoMap']);
        expect(filterChoices(choices, 'TOPO').map((item) => item.id)).toEqual(['IGN Plan', 'OpenTopoMap']);
    });

    it('is empty when nothing matches', () => {
        expect(filterChoices(choices, 'swiss')).toEqual([]);
    });
});
