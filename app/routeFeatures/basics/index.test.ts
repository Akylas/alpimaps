import { get } from 'svelte/store';
import { describe, expect, it, vi } from 'vitest';

vi.mock('~/helpers/formatter', () => ({
    convertDurationSeconds: (seconds: number) => `${seconds}s`,
    convertElevation: (meters: number) => `${meters}m`,
    formatDistance: (meters: number) => `${meters}u`,
    formatFamilyValue: () => ''
}));
vi.mock('~/helpers/locale', () => ({ formatTime: () => '', lc: (key: string) => key }));

import { routeFeatures, routeLenses } from '~/routeFeatures/registry';
import '~/routeFeatures/basics';

function overviewFacts(item: object) {
    const ctx = { item } as Parameters<typeof routeLenses>[1];
    return routeLenses(get(routeFeatures), ctx)
        .find((lens) => lens.id === 'overview')
        .headline(ctx).facts;
}

describe('overview headline', () => {
    const route = { totalDistance: 12000, totalTime: 3600 };

    it('reads distance, duration, then the ascent and the descent', () => {
        const facts = overviewFacts({ route, properties: { ascent: 800, descent: 750 } });
        expect(facts.map((fact) => fact.icon)).toEqual(['mdi-arrow-left-right', 'mdi-timer-outline', 'mdi-arrow-top-right', 'mdi-arrow-bottom-right']);
        expect(facts.map((fact) => fact.text)).toEqual(['12000u', '3600s', '800m', '750m']);
    });

    it('takes them from the profile when there is one', () => {
        const facts = overviewFacts({ route, properties: { ascent: 1, descent: 1 }, profile: { max: 2000, dplus: 900, dmin: -300 } });
        expect(facts.map((fact) => fact.text)).toEqual(['12000u', '3600s', '900m', '300m']);
    });

    it('leaves out a descent that is none', () => {
        expect(overviewFacts({ route, properties: { ascent: 800 } }).map((fact) => fact.icon)).toEqual(['mdi-arrow-left-right', 'mdi-timer-outline', 'mdi-arrow-top-right']);
    });
});
