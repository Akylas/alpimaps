import { describe, expect, it, vi } from 'vitest';

vi.mock('@nativescript-community/ui-bottomsheet/svelte', () => ({ showBottomSheet: vi.fn() }));
vi.mock('@shared/utils/showError', () => ({ showError: vi.fn() }));
vi.mock('~/features/trains/transitSheet', () => ({ TRANSIT_SHEET_DETENTS: [] }));
vi.mock('~/helpers/locale', () => ({ lc: (key: string) => key }));
vi.mock('~/mapModules/ItemFormatter', () => ({ formatter: {} }));
vi.mock('~/mapModules/MapModule', () => ({ getMapContext: vi.fn() }));
vi.mock('~/mapModules/mapFeatures', () => ({ registerMapFeature: vi.fn() }));

import { itemIsTransitStop, stopIcon } from '~/features/trains/stop';

const point = (properties: Record<string, string>) => ({ geometry: { type: 'Point' as const, coordinates: [2.35, 48.85] }, properties });

describe('itemIsTransitStop', () => {
    it('takes bus stops, tram stops and metro stations and entrances', () => {
        expect(itemIsTransitStop(point({ class: 'bus' }))).toBe(true);
        expect(itemIsTransitStop(point({ class: 'railway', subclass: 'tram_stop' }))).toBe(true);
        expect(itemIsTransitStop(point({ class: 'railway', subclass: 'subway' }))).toBe(true);
        expect(itemIsTransitStop(point({ class: 'railway', subclass: 'subway_entrance' }))).toBe(true);
    });

    it('takes a geocoder result for a metro station or entrance', () => {
        expect(itemIsTransitStop(point({ osm_key: 'railway', osm_value: 'subway_entrance' }))).toBe(true);
    });

    it('leaves rail stations to their own board, and lines to their own page', () => {
        expect(itemIsTransitStop(point({ class: 'railway', subclass: 'station' }))).toBe(false);
        expect(itemIsTransitStop({ ...point({ class: 'bus' }), route: { osmid: 1 } } as any)).toBe(false);
    });
});

describe('stopIcon', () => {
    it('is a subway for a metro stop and a bus for the others', () => {
        expect(stopIcon(point({ class: 'railway', subclass: 'subway' }))).toBe('mdi-subway-variant');
        expect(stopIcon(point({ class: 'bus' }))).toBe('mdi-bus');
    });
});
