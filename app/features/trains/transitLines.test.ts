import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// a webpack DefinePlugin global
vi.hoisted(() => vi.stubGlobal('DEV_LOG', false));
vi.mock('@akylas/nativescript-app-utils/error', () => ({ NoNetworkError: class extends Error {} }));
// the worker does what the real one does, in the same thread
vi.mock('@akylas/nativescript-app-utils/worker/BaseWorkerHandler', async () => {
    const { transitLineFeatures } = await import('~/features/trains/transitLinesData');
    return {
        createOneTimeWorkerHandler: () => ({
            sendMessageToWorker: async (_type: string, { area, areaKey, path }: { area: any; areaKey: string; path: string }) =>
                JSON.stringify(transitLineFeatures(JSON.parse(readFileSync(path, 'utf8')), areaKey, area))
        })
    };
});
vi.mock('@shared/utils/showError', () => ({ showError: vi.fn() }));
vi.mock('@shared/utils/svelte/ui', () => ({ navigate: vi.fn() }));
const getRouteShapes = vi.fn();
vi.mock('~/features/trains/TransitousService', () => ({ transitousService: { getRouteShapes: (...args) => getRouteShapes(...args) } }));
vi.mock('~/helpers/locale', () => ({ lc: (key: string) => key }));
vi.mock('~/mapModules/MapModule', () => ({ getMapContext: vi.fn() }));
vi.mock('~/mapModules/featurePicker', () => ({ FeaturePicker: class {}, isPickerPending: () => false }));
vi.mock('~/mapModules/mapFeatures', () => ({ registerMapFeature: vi.fn() }));
vi.mock('~/mapModules/registry', () => ({ registerMapModule: vi.fn() }));
vi.mock('~/stores/mapStore', () => ({ mapActivity: { set: vi.fn() }, preloading: {} }));
vi.mock('~/utils/ui/index.common', () => ({ showSnack: vi.fn() }));
vi.mock('~/stores/settingsStore', () => ({
    settingsStore: (_key: string, value: unknown) => ({ subscribe: (run: (value: unknown) => void) => (run(value), () => {}), set: vi.fn(), update: vi.fn() })
}));

import { boxAround, getBoxFeatures, lineFromFeature } from '~/features/trains/transitLines';

describe('boxAround', () => {
    const bounds = { southwest: { lat: 48.85, lon: 2.33 }, northeast: { lat: 48.86, lon: 2.36 } };

    it('covers the bounds and half of them around, out to the grid', () => {
        const { max, min } = boxAround(bounds);
        expect(min.lat).toBeLessThanOrEqual(48.85 - 0.005);
        expect(min.lon).toBeLessThanOrEqual(2.33 - 0.015);
        expect(max.lat).toBeGreaterThanOrEqual(48.86 + 0.005);
        expect(max.lon).toBeGreaterThanOrEqual(2.36 + 0.015);
        expect(max.lat - min.lat).toBeLessThan(0.05);
    });

    it('gives round numbers, so that a request is the same each time', () => {
        const { max, min } = boxAround(bounds);
        for (const value of [min.lat, min.lon, max.lat, max.lon]) {
            expect(value).toBe(Math.round(value * 1e4) / 1e4);
        }
    });

    it('is the same box for a small pan, and a new one for a far pan', () => {
        const panned = { southwest: { lat: 48.8505, lon: 2.3305 }, northeast: { lat: 48.8605, lon: 2.3605 } };
        const far = { southwest: { lat: 48.95, lon: 2.53 }, northeast: { lat: 48.96, lon: 2.56 } };
        expect(boxAround(panned).key).toBe(boxAround(bounds).key);
        expect(boxAround(far).key).not.toBe(boxAround(bounds).key);
    });
});

describe('getBoxFeatures', () => {
    const box = { key: 'grenoble', min: { lat: 45.18, lon: 5.7 }, max: { lat: 45.195, lon: 5.72 } };
    // a tram between two stops, in the box
    const answer = JSON.stringify({
        routes: [{ mode: 'TRAM', transitRoutes: [{ id: '91', shortName: 'A', color: '3376b8' }], segments: [{ from: 0, to: 1, polyline: 0 }] }],
        polylines: [{ polyline: { points: 'gexrGggya@g^g^', precision: 5 } }],
        stops: [
            { stopId: 'A', lat: 45.185, lon: 5.705 },
            { stopId: 'B', lat: 45.19, lon: 5.71 }
        ]
    });
    // the answer is a file: megabytes of text never go through the main thread
    const answerPath = join(mkdtempSync(join(tmpdir(), 'transit-lines-')), 'answer.json');
    writeFileSync(answerPath, answer);

    beforeEach(() => {
        getRouteShapes.mockReset();
    });

    it('gives the lines the worker made of the answer, as features of the box', async () => {
        getRouteShapes.mockResolvedValue(answerPath);
        const features = await getBoxFeatures(box);
        expect(getRouteShapes).toHaveBeenCalledWith({ min: box.min, max: box.max });
        expect(features.map((feature) => [feature.id, feature.properties.route_short_name, feature.properties.line_id])).toEqual([['grenoble|TRAM|A|3376b8|0', 'A', '91']]);
    });

    it('lets an error through', async () => {
        getRouteShapes.mockRejectedValue(new Error('offline'));
        await expect(getBoxFeatures(box)).rejects.toThrow('offline');
    });
});

describe('lineFromFeature', () => {
    it('makes a line the line page can show from what the map said of it: no trip, the page finds one', () => {
        const position = { lat: 48.85, lon: 2.33 };
        const line = lineFromFeature({ route_id: 'SUBWAY|4|a0006e', line_id: '117', route_short_name: '4', route_color: '#a0006e', route_type: 1 }, position);
        expect(line).toMatchObject({ id: '117', shortName: '4', mode: 'SUBWAY', color: '#a0006e', position, stopIds: [], directions: [] });
    });
});
