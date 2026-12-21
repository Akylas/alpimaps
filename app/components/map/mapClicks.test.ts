import { beforeEach, describe, expect, it, vi } from 'vitest';
import { writable } from 'svelte/store';

vi.hoisted(() => {
    vi.stubGlobal('DEV_LOG', false);
});

const picker = vi.hoisted(() => ({ add: vi.fn(() => true), cancel: vi.fn(), pending: false, ignoreNext: false, overlayPending: false }));

vi.mock('@nativescript/core', () => ({ Utils: { layout: { toDeviceIndependentPixels: (value: number) => value } } }));
vi.mock('@shared/utils/showError', () => ({ showError: vi.fn() }));
vi.mock('~/mapModules/MapModule', () => ({
    ClickType: { SINGLE: 'CLICK_TYPE_SINGLE', LONG: 'CLICK_TYPE_LONG', DOUBLE: 'CLICK_TYPE_DOUBLE', DUAL: 'CLICK_TYPE_DUAL' }
}));
vi.mock('~/mapModules/featurePicker', () => ({
    FeaturePicker: class {
        add = picker.add;
        cancel = picker.cancel;
        get pending() {
            return picker.pending;
        }
    },
    clearIgnoreNextMapClick: vi.fn(),
    consumeIgnoreNextMapClick: () => picker.ignoreNext,
    isOverlayPickerPending: () => picker.overlayPending
}));
vi.mock('~/mapModules/mapFeatures', () => ({ featureShowsItemButtons: () => false }));
vi.mock('~/mapModules/mapPointMenu', () => ({ showMapPointMenu: vi.fn() }));
vi.mock('~/routeFeatures/lens/sections', () => ({ isLensFeature: (data) => !!data.lens }));

import { get } from 'svelte/store';
import { showMapPointMenu } from '~/mapModules/mapPointMenu';
import { createMapClicks } from './mapClicks';

const SINGLE = 'CLICK_TYPE_SINGLE';
const LONG = 'CLICK_TYPE_LONG';

function setup(handledByModules: unknown = false) {
    const selectedItem = writable<any>(null);
    const selection = {
        didIgnoreAlreadySelected: false,
        selectItem: vi.fn(),
        showMarkerAt: vi.fn(),
        moveMarkerTo: vi.fn(),
        hideMarker: vi.fn()
    };
    const mapContext = { runOnModules: vi.fn(() => handledByModules) } as any;
    const unFocusSearch = vi.fn();
    const itemModule = { getFeature: vi.fn() };
    const clicks = createMapClicks({
        mapContext,
        selectedItem,
        selection: selection as any,
        getMap: () => ({ camera: () => ({ mapToScreen: () => ({ x: 10, y: 20 }) }) }) as any,
        getMapView: () => ({}) as any,
        getItemModule: () => itemModule,
        getBottomSheetInner: () => undefined,
        unFocusSearch
    });
    return { clicks, itemModule, mapContext, selectedItem, selection, unFocusSearch };
}
const position = { lat: 45.1, lon: 5.2 };

describe('createMapClicks', () => {
    beforeEach(() => {
        picker.pending = false;
        picker.ignoreNext = false;
        picker.overlayPending = false;
        picker.add.mockClear();
        vi.mocked(showMapPointMenu).mockReset();
    });

    describe('a tap on the map', () => {
        it('selects the place under it, as interesting only when nothing is selected', () => {
            const { clicks, selectedItem, selection } = setup();
            clicks.onMainMapClicked({ data: { clickType: SINGLE, position } as any });
            expect(selection.selectItem).toHaveBeenLastCalledWith({ item: { geometry: { type: 'Point', coordinates: [5.2, 45.1] }, properties: {} }, isFeatureInteresting: true });
            selectedItem.set({ id: 1 });
            clicks.onMainMapClicked({ data: { clickType: SINGLE, position } as any });
            expect(selection.selectItem).toHaveBeenLastCalledWith(expect.objectContaining({ isFeatureInteresting: false }));
        });

        it('leaves it to the modules that handle it', () => {
            const { clicks, selection } = setup(true);
            clicks.onMainMapClicked({ data: { clickType: SINGLE, position } as any });
            expect(selection.selectItem).not.toHaveBeenCalled();
        });

        it('drops the tap a feature picker asked to ignore', () => {
            const { clicks, mapContext, unFocusSearch } = setup();
            picker.ignoreNext = true;
            clicks.onMainMapClicked({ data: { clickType: SINGLE, position } as any });
            expect(mapContext.runOnModules).not.toHaveBeenCalled();
            expect(unFocusSearch).not.toHaveBeenCalled();
        });

        it('drops the tap that follows the one on an already selected feature', () => {
            const { clicks, mapContext, selection } = setup();
            selection.didIgnoreAlreadySelected = true;
            clicks.onMainMapClicked({ data: { clickType: SINGLE, position } as any });
            expect(selection.didIgnoreAlreadySelected).toBe(false);
            expect(mapContext.runOnModules).not.toHaveBeenCalled();
        });
    });

    describe('a long press', () => {
        it('pins the place while its menu is open, then unpins it unless it got selected', async () => {
            const { clicks, selection } = setup();
            clicks.onMainMapClicked({ data: { clickType: LONG, position } as any });
            await vi.waitFor(() => expect(selection.hideMarker).toHaveBeenCalled());
            expect(selection.showMarkerAt).toHaveBeenCalledWith(position);
            expect(showMapPointMenu).toHaveBeenCalledWith(position, expect.anything(), { x: 10, y: 20 });
        });

        it('keeps the pin on the place that got selected', async () => {
            const { clicks, selectedItem, selection } = setup();
            vi.mocked(showMapPointMenu).mockImplementation(async () => selectedItem.set({ geometry: { type: 'Point', coordinates: [5.3, 45.2] } }));
            clicks.onMainMapClicked({ data: { clickType: LONG, position } as any });
            await vi.waitFor(() => expect(selection.moveMarkerTo).toHaveBeenCalledWith([5.3, 45.2]));
            expect(selection.hideMarker).not.toHaveBeenCalled();
        });
    });

    describe('a tap on a vector tile feature', () => {
        const feature = (overrides = {}) =>
            ({
                clickType: SINGLE,
                featureData: { osmid: 42, name: 'Peak' },
                featureGeometry: { type: 'Point' },
                featureId: 7,
                featureLayerName: 'poi',
                featurePosition: { lat: 45.5, lon: 5.5 },
                layer: {},
                position,
                ...overrides
            }) as any;

        it('selects the feature at its own position and takes the tap', () => {
            const { clicks, selection } = setup();
            expect(clicks.onVectorTileClicked(feature())).toBe(true);
            expect(selection.selectItem).toHaveBeenCalledWith(
                expect.objectContaining({ isFeatureInteresting: true, item: { properties: { featureId: 7, osmid: 42, name: 'Peak', layer: 'poi' }, geometry: { type: 'Point', coordinates: [5.5, 45.5] } } })
            );
        });

        it('uses the tap position for a line or a polygon', () => {
            const { clicks, selection } = setup();
            clicks.onVectorTileClicked(feature({ featureGeometry: { type: 'LineString' } }));
            expect(selection.selectItem).toHaveBeenCalledWith(expect.objectContaining({ item: expect.objectContaining({ geometry: { type: 'Point', coordinates: [5.2, 45.1] } }) }));
        });

        it('collects the routes for the picker instead of selecting', () => {
            const { clicks, selection } = setup();
            expect(clicks.onVectorTileClicked(feature({ featureLayerName: 'route', featureData: { osmid: 9, name: 'GR' } }))).toBe(false);
            expect(picker.add).toHaveBeenCalledWith(expect.objectContaining({ route: { osmid: 9 } }));
            expect(selection.selectItem).not.toHaveBeenCalled();
        });

        it('lets an overlay picker in progress finish', () => {
            const { clicks, mapContext } = setup();
            picker.overlayPending = true;
            expect(clicks.onVectorTileClicked(feature())).toBe(false);
            expect(mapContext.runOnModules).not.toHaveBeenCalled();
        });

        it('ignores the tap on the feature already selected, and the next map tap with it', () => {
            const { clicks, selectedItem, selection } = setup();
            selectedItem.set({ properties: { osmid: 42, id: 3 } });
            expect(clicks.onVectorTileClicked(feature())).toBe(false);
            expect(selection.didIgnoreAlreadySelected).toBe(true);
            expect(selection.selectItem).not.toHaveBeenCalled();
            expect(get(selectedItem)).not.toBeNull();
        });

        it('always answers a real boolean, whatever the modules answered', () => {
            const { clicks } = setup(undefined);
            expect(clicks.onVectorTileClicked(feature({ clickType: LONG }))).toBe(false);
        });
    });

    describe('a tap on a map element', () => {
        it('selects an item built from its metadata, JSON fields parsed', () => {
            const { clicks, selection } = setup();
            const data = { clickType: SINGLE, elementPosition: { lat: 45.5, lon: 5.5 }, metaData: { name: 'Pin', extra: '{"a":1}' }, position } as any;
            expect(clicks.onVectorElementClicked(data)).toBe(true);
            expect(selection.selectItem).toHaveBeenCalledWith({
                item: { geometry: { type: 'Point', coordinates: [5.5, 45.5] }, properties: { name: 'Pin', extra: { a: 1 } } },
                isFeatureInteresting: true
            });
        });

        it('takes the tap on a navigation instruction without selecting', () => {
            const { clicks, selection } = setup();
            const data = { clickType: SINGLE, elementPosition: position, metaData: { instruction: '{"turn":1}' }, position } as any;
            expect(clicks.onVectorElementClicked(data)).toBe(true);
            expect(selection.selectItem).not.toHaveBeenCalled();
        });
    });

    describe('a tap on a feature of the items layer', () => {
        it('selects the saved item, unless it is the selected one', () => {
            const { clicks, itemModule, selectedItem, selection } = setup();
            itemModule.getFeature.mockReturnValue({ id: 5, geometry: { type: 'Point', coordinates: [1, 2] }, properties: {} });
            const data = { clickType: SINGLE, featureData: { id: 5 }, featurePosition: position, position } as any;
            expect(clicks.onVectorTileElementClicked(data)).toBe(true);
            expect(selection.selectItem).toHaveBeenCalledTimes(1);
            selectedItem.set({ id: 5 });
            expect(clicks.onVectorTileElementClicked(data)).toBe(true);
            expect(selection.selectItem).toHaveBeenCalledTimes(1);
        });

        it('is not ours when the id is not a saved item', () => {
            const { clicks, itemModule } = setup();
            itemModule.getFeature.mockReturnValue(undefined);
            expect(clicks.onVectorTileElementClicked({ clickType: SINGLE, featureData: { id: 1 }, featurePosition: position, position } as any)).toBe(false);
        });

        it('hands a lens plate to the modules', () => {
            const { clicks, mapContext } = setup();
            expect(clicks.onVectorTileElementClicked({ clickType: SINGLE, featureData: { lens: true }, featurePosition: position, position } as any)).toBe(true);
            expect(mapContext.runOnModules).toHaveBeenCalledWith('onVectorTileElementClicked', expect.anything());
        });
    });
});
