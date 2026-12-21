import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
    vi.stubGlobal('DEV_LOG', false);
    vi.stubGlobal('__ANDROID__', false);
});

const settings = vi.hoisted(() => new Map<string, unknown>());
vi.mock('@nativescript/core', () => ({
    ApplicationSettings: {
        setNumber: (key: string, value: number) => settings.set(key, value),
        setString: (key: string, value: string) => settings.set(key, value),
        remove: (key: string) => settings.delete(key)
    }
}));

import { createAppUrlHandler } from './appUrl';

function setup(loaded = true) {
    const camera = { zoom: vi.fn(), position: vi.fn() };
    const deps = {
        getMap: () => (loaded ? ({ camera: () => camera } as any) : undefined),
        getDirectionsPanel: () => directionsPanel,
        getSearchView: () => searchView,
        getItemModule: () => itemModule,
        selectItem: vi.fn(),
        showLoading: vi.fn()
    };
    const directionsPanel = { addStartPoint: vi.fn(), addStopPoint: vi.fn() };
    const searchView = { searchForQuery: vi.fn() };
    const itemModule = { importGPXFile: vi.fn(), importGeoJSONFile: vi.fn() };
    return { camera, deps, directionsPanel, handler: createAppUrlHandler(deps), itemModule, searchView };
}

describe('createAppUrlHandler', () => {
    beforeEach(() => settings.clear());

    it('selects the place of a geo: link and zooms to its z', async () => {
        const { camera, deps, handler } = setup();
        await handler('geo:45.1,5.2?z=12');
        expect(camera.zoom).toHaveBeenCalledWith(12);
        expect(camera.position).toHaveBeenCalledWith([5.2, 45.1]);
        expect(deps.selectItem).toHaveBeenCalledWith({
            item: { properties: { name: undefined }, geometry: { coordinates: [5.2, 45.1] } },
            isFeatureInteresting: true
        });
    });

    it('keeps the place of a geo: link for after the map is ready', async () => {
        const { deps, handler } = setup(false);
        await handler('geo:45.1,5.2?z=12');
        expect(settings.get('mapZoom')).toBe(12);
        expect(JSON.parse(settings.get('mapFocusPos') as string)).toEqual({ lat: 45.1, lon: 5.2 });
        expect(JSON.parse(settings.get('selectPosOnLoad') as string).geometry.coordinates).toEqual([5.2, 45.1]);
        expect(deps.selectItem).not.toHaveBeenCalled();
    });

    it('searches the q of a geo: link without a position', async () => {
        const { handler, searchView } = setup();
        await handler('geo:0,0?q=boulangerie');
        expect(searchView.searchForQuery).toHaveBeenCalledWith('boulangerie');
    });

    it('adds the start and the end of a Google Maps route', async () => {
        const { directionsPanel, handler } = setup();
        await handler('https://www.google.com/maps/dir/?saddr=45.1,5.2&daddr=46.5,6.5');
        expect(directionsPanel.addStartPoint).toHaveBeenCalledWith({ lat: 45.1, lon: 5.2 });
        expect(directionsPanel.addStopPoint).toHaveBeenCalledWith({ lat: 46.5, lon: 6.5 });
    });

    it('imports a gpx file', async () => {
        const { handler, itemModule } = setup();
        await handler('/storage/track.gpx');
        expect(itemModule.importGPXFile).toHaveBeenCalledWith('/storage/track.gpx');
    });

    it('searches any other text, + as a space', async () => {
        const { handler, searchView } = setup();
        await handler('col+du+galibier');
        expect(searchView.searchForQuery).toHaveBeenCalledWith('col du galibier');
    });

    it('keeps a search for after the map is ready', async () => {
        const { handler } = setup(false);
        await handler('col+du+galibier');
        expect(settings.get('searchOnLoad')).toBe('col du galibier');
    });
});
