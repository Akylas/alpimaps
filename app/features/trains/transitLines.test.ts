import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// a webpack DefinePlugin global
vi.hoisted(() => vi.stubGlobal('DEV_LOG', false));
const worker = vi.hoisted(() => ({ fails: false }));
vi.mock('@akylas/nativescript-app-utils/error', () => ({ NoNetworkError: class extends Error {} }));
vi.mock('@nativescript/core', async () => {
    const { existsSync: exists, rmSync: remove } = await import('node:fs');
    return { File: { exists, fromPath: (path: string) => ({ removeSync: () => remove(path) }) } };
});
// the worker does what the real one does, in the same thread: it reads the file and deletes it
vi.mock('@akylas/nativescript-app-utils/worker/BaseWorkerHandler', async () => {
    const { transitLineFeatures } = await import('~/features/trains/transitLinesData');
    return {
        createOneTimeWorkerHandler: () => ({
            sendMessageToWorker: async (_type: string, { area, areaKey, path }: { area: any; areaKey: string; path: string }) => {
                if (worker.fails) {
                    throw new Error('worker failed');
                }
                const segments = JSON.parse(readFileSync(path, 'utf8'));
                rmSync(path);
                return JSON.stringify(transitLineFeatures(segments, areaKey, area));
            }
        })
    };
});
vi.mock('@shared/utils/showError', () => ({ showError: vi.fn() }));
// the count of the transit button: the follow service reaches the native plugin
vi.mock('~/features/trains/TrainFollowService', () => ({ trainFollowService: { followedIds: { subscribe: () => () => undefined } } }));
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

import { cellsAround, cellsToDrop, getCellFeatures, lineFromFeature } from '~/features/trains/transitLines';

describe('cellsAround', () => {
    // a view of Paris about 3 x 1 km
    const bounds = { southwest: { lat: 48.85, lon: 2.33 }, northeast: { lat: 48.86, lon: 2.36 } };

    it('gives the cell of the view, whatever the view: the same cell is the same request', () => {
        const [cell] = cellsAround(bounds);
        const zoomedIn = { southwest: { lat: 48.852, lon: 2.335 }, northeast: { lat: 48.853, lon: 2.337 } };
        const panned = { southwest: { lat: 48.8505, lon: 2.3305 }, northeast: { lat: 48.8605, lon: 2.3605 } };
        expect(cellsAround(zoomedIn)).toEqual([cell]);
        expect(cellsAround(panned)).toEqual([cell]);
        expect(cell.min.lat).toBeLessThanOrEqual(48.85);
        expect(cell.max.lat).toBeGreaterThanOrEqual(48.86);
        expect(cell.min.lon).toBeLessThanOrEqual(2.33);
        expect(cell.max.lon).toBeGreaterThanOrEqual(2.36);
    });

    it('gives cells of one size, on a grid, with round numbers', () => {
        const wide = { southwest: { lat: 48.5, lon: 2.0 }, northeast: { lat: 49.0, lon: 2.6 } };
        const cells = cellsAround(wide);
        expect(cells.length).toBeGreaterThan(4);
        const [first] = cells;
        const height = first.max.lat - first.min.lat;
        const width = first.max.lon - first.min.lon;
        for (const { key, max, min } of cells) {
            expect(max.lat - min.lat).toBeCloseTo(height, 6);
            expect(max.lon - min.lon).toBeCloseTo(width, 6);
            // a whole number of cells from the first
            expect((min.lat - first.min.lat) / height).toBeCloseTo(Math.round((min.lat - first.min.lat) / height), 3);
            expect((min.lon - first.min.lon) / width).toBeCloseTo(Math.round((min.lon - first.min.lon) / width), 3);
            for (const value of [min.lat, min.lon, max.lat, max.lon]) {
                expect(value).toBe(Math.round(value * 1e4) / 1e4);
            }
            expect(key).toBe(`${min.lat}:${min.lon}`);
        }
        expect(new Set(cells.map((cell) => cell.key)).size).toBe(cells.length);
    });

    it('gives every cell the view touches, and no more', () => {
        const [cell] = cellsAround(bounds);
        const astride = { southwest: { lat: cell.max.lat - 0.005, lon: cell.max.lon - 0.005 }, northeast: { lat: cell.max.lat + 0.005, lon: cell.max.lon + 0.005 } };
        expect(cellsAround(astride)).toHaveLength(4);
    });

    it('adds the cells within a margin of the view, a share of its size', () => {
        const [cell] = cellsAround(bounds);
        const nearEdge = { southwest: { lat: cell.min.lat + 0.01, lon: cell.min.lon + 0.01 }, northeast: { lat: cell.min.lat + 0.02, lon: cell.min.lon + 0.02 } };
        expect(cellsAround(nearEdge)).toHaveLength(1);
        // the view is 0.01 across and 0.01 from the edge: half of it more does not reach the next cell, one and a half does
        expect(cellsAround(nearEdge, 0.5)).toHaveLength(1);
        expect(cellsAround(nearEdge, 1.5).length).toBeGreaterThan(1);
    });

    it('starts with the cell of the middle of the view, the one that is asked for first', () => {
        const [cell] = cellsAround(bounds);
        const centred = { southwest: { lat: cell.max.lat - 0.01, lon: cell.max.lon - 0.03 }, northeast: { lat: cell.max.lat + 0.03, lon: cell.max.lon + 0.005 } };
        const cells = cellsAround(centred);
        expect(cells).toHaveLength(4);
        // the middle of the view is at lat max + 0.01, lon max - 0.0125: the cell above the edge, left of the column
        expect(cells[0].key).toBe(`${cell.max.lat}:${cell.min.lon}`);
    });
});

describe('cellsToDrop', () => {
    const cellAt = (lat: number, lon: number) => ({ key: `${lat}:${lon}`, min: { lat, lon }, max: { lat: lat + 0.08, lon: lon + 0.1 } });
    const center = { lat: 0.04, lon: 0.05 };

    it('drops nothing while the cells held are not too many', () => {
        expect(cellsToDrop([cellAt(0, 0), cellAt(0, 0.1)], [cellAt(0, 0)], center, 2)).toEqual([]);
    });

    it('drops the cells that are the farthest from the view first', () => {
        const held = [cellAt(0, 0.1), cellAt(0, 0.5), cellAt(0, 0.3), cellAt(0, 0)];
        expect(cellsToDrop(held, [cellAt(0, 0)], center, 2)).toEqual(['0:0.5', '0:0.3']);
    });

    it('never drops a cell the view needs, even when they are more than the limit', () => {
        const wanted = [cellAt(0, 0), cellAt(0, 0.1), cellAt(0, 0.2)];
        expect(cellsToDrop([...wanted, cellAt(0, 0.4)], wanted, center, 2)).toEqual(['0:0.4']);
    });
});

describe('getCellFeatures', () => {
    const cell = { key: 'grenoble', min: { lat: 45.18, lon: 5.7 }, max: { lat: 45.195, lon: 5.72 } };
    // a tram between two stops, in the cell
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

    beforeEach(() => {
        getRouteShapes.mockReset();
        worker.fails = false;
        writeFileSync(answerPath, answer);
    });

    it('gives the lines the worker made of the answer, as features of the cell', async () => {
        getRouteShapes.mockResolvedValue(answerPath);
        const features = await getCellFeatures(cell);
        expect(getRouteShapes).toHaveBeenCalledWith({ min: cell.min, max: cell.max });
        expect(features.map((feature) => [feature.id, feature.properties.route_short_name, feature.properties.line_id])).toEqual([['grenoble|TRAM|A|3376b8|0', 'A', '91']]);
    });

    it('lets an error through', async () => {
        getRouteShapes.mockRejectedValue(new Error('offline'));
        await expect(getCellFeatures(cell)).rejects.toThrow('offline');
    });

    it('deletes the answer file when the worker fails: nothing else would', async () => {
        getRouteShapes.mockResolvedValue(answerPath);
        worker.fails = true;
        await expect(getCellFeatures(cell)).rejects.toThrow('worker failed');
        expect(existsSync(answerPath)).toBe(false);
    });
});

describe('lineFromFeature', () => {
    it('makes a line the line page can show from what the map said of it: no trip, the page finds one', () => {
        const position = { lat: 48.85, lon: 2.33 };
        const line = lineFromFeature({ route_id: 'SUBWAY|4|a0006e', line_id: '117', route_short_name: '4', route_color: '#a0006e', route_type: 1 }, position);
        expect(line).toMatchObject({ id: '117', shortName: '4', mode: 'SUBWAY', color: '#a0006e', position, stopIds: [], directions: [] });
    });
});
