import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
    vi.stubGlobal('DEV_LOG', false);
});

vi.mock('@nativescript/core', () => ({
    Color: class {
        constructor(private value: string) {}
        setAlpha() {
            return this;
        }
        get hex() {
            return this.value;
        }
    }
}));
vi.mock('~/helpers/theme', () => ({ isEInk: false }));
vi.mock('~/mapModules/UserLocationModule', () => ({ getUserBitmapUrl: () => 'ring.png' }));
vi.mock('~/services/PackageService', () => ({ packageService: { hasElevation: () => false } }));
vi.mock('~/stores/mapStore', async () => {
    const { writable: store } = await import('svelte/store');
    return { itemLock: store(false) };
});
vi.mock('~/stores/terrainStore', async () => {
    const { writable: store } = await import('svelte/store');
    return { peakFinderActive: store(false) };
});

vi.mock('../../variables', async () => {
    const { writable: store } = await import('svelte/store');
    return { colors: store({ colorPrimary: '#112233' }) };
});

import { get } from 'svelte/store';
import watcher from '~/helpers/watcher';
import { itemLock } from '~/stores/mapStore';
import { peakFinderActive } from '~/stores/terrainStore';
import { createMapSelection } from './mapSelection';

function setup() {
    const marker = { handle: 'marker', set: vi.fn() };
    const source = { id: 'source', call: vi.fn() };
    const layer = { trySet: vi.fn(), onElementClick: vi.fn() };
    const map = { source: vi.fn(() => source), object: vi.fn(() => marker), buildLayer: vi.fn(() => layer) };
    const mapContext = { mapDecoder: { call: vi.fn() }, innerDecoder: { call: vi.fn() }, runOnModules: vi.fn() } as any;
    const selectedItem = watcher<any>(null, () => undefined);
    const deps = {
        mapContext,
        selectedItem,
        getMap: () => map as any,
        getItemModule: () => ({ onItemSelected: vi.fn() }),
        addLayer: vi.fn(),
        onMarkerClicked: vi.fn(() => true),
        endPendingFit: vi.fn(),
        zoomToItem: vi.fn(),
        peekItemSheet: vi.fn(),
        closeItemSheet: vi.fn(),
        setTimeout: vi.fn()
    };
    return { deps, marker, mapContext, selection: createMapSelection(deps), selectedItem };
}
const place = (properties: Record<string, unknown> = {}) => ({ geometry: { type: 'Point', coordinates: [5.2, 45.1] }, properties }) as any;

describe('createMapSelection', () => {
    beforeEach(() => {
        itemLock.set(false);
        peakFinderActive.set(false);
    });

    it('selects a place: sheet raised, ring shown, its numeric id given to the style', async () => {
        const { deps, mapContext, selection, selectedItem } = setup();
        const item = place({ id: 123 });
        await selection.selectItem({ item, isFeatureInteresting: true });
        expect(get(selectedItem)).toBe(item);
        expect(deps.peekItemSheet).toHaveBeenCalledWith({ showCard: undefined, showButtons: false });
        expect(deps.addLayer).toHaveBeenCalledWith(expect.anything(), 'selection');
        expect(mapContext.innerDecoder.call).toHaveBeenCalledWith('setStyleParameters', { selected_id: '123', selected_id_str: '', selected_osmid: '0' });
    });

    it('gives a string id to selected_id_str', async () => {
        const { mapContext, selection } = setup();
        await selection.selectItem({ item: place({ id: 'node/1' }), isFeatureInteresting: true });
        expect(mapContext.innerDecoder.call).toHaveBeenCalledWith('setStyleParameters', { selected_id_str: 'node/1', selected_id: '0', selected_osmid: '0' });
    });

    it('resets the style ids when the selection goes', async () => {
        const { deps, mapContext, selection, selectedItem } = setup();
        await selection.selectItem({ item: place({ id: 123 }), isFeatureInteresting: true });
        mapContext.innerDecoder.call.mockClear();
        selection.unselectItem();
        expect(get(selectedItem)).toBeNull();
        expect(mapContext.innerDecoder.call).toHaveBeenCalledWith('setStyleParameters', { selected_id: '0', selected_id_str: '' });
        expect(deps.closeItemSheet).toHaveBeenCalled();
    });

    it('keeps the item of a followed route until it is forced out', async () => {
        const { selection, selectedItem } = setup();
        const item = place({ id: 1 });
        await selection.selectItem({ item, isFeatureInteresting: true });
        itemLock.set(true);
        selection.unselectItem();
        expect(get(selectedItem)).toBe(item);
        selection.unselectItem(true, true);
        expect(get(selectedItem)).toBeNull();
        expect(get(itemLock)).toBe(false);
    });

    it('ignores a selection while the peak finder owns the screen', async () => {
        const { deps, selection, selectedItem } = setup();
        peakFinderActive.set(true);
        await selection.selectItem({ item: place({ id: 1 }), isFeatureInteresting: true });
        expect(get(selectedItem)).toBeNull();
        expect(deps.peekItemSheet).not.toHaveBeenCalled();
    });

    it('unselects what a search result that is not interesting stands for', async () => {
        const { selection, selectedItem } = setup();
        await selection.selectItem({ item: place({ id: 1 }), isFeatureInteresting: true });
        await selection.selectItem({ item: place({ id: 2 }) });
        expect(get(selectedItem)).toBeNull();
    });

    it('rebuilds its ring and layer on a new native map', async () => {
        const { deps, marker, selection } = setup();
        await selection.selectItem({ item: place({ id: 1 }), isFeatureInteresting: true });
        selection.reset();
        marker.set.mockImplementation(() => {
            throw new Error('BAD_HANDLE');
        });
        expect(() => selection.unselectItem()).not.toThrow();
        marker.set.mockReset();
        await selection.selectItem({ item: place({ id: 2 }), isFeatureInteresting: true });
        expect(deps.addLayer).toHaveBeenCalledTimes(2);
    });
});
