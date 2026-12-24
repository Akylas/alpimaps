import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mapContext } = vi.hoisted(() => {
    const dataSource = { id: 'data-source', createLayer: vi.fn(() => 7), setGeoJSON: vi.fn(), deleteLayer: vi.fn() };
    const map = {
        source: vi.fn(() => dataSource),
        buildLayer: vi.fn(() => ({ onFeatureClick: vi.fn(), destroy: vi.fn() }))
    };
    return {
        mapContext: { dataSource, map, getMap: () => map, innerDecoder: { id: 'decoder' }, addLayer: vi.fn(), removeLayer: vi.fn(), replaceLayer: vi.fn() }
    };
});

vi.mock('~/mapModules/MapModule', () => ({ getMapContext: () => mapContext }));

import { createOverlayLayer } from '~/features/trains/overlayLayer';

const FEATURE: GeoJSON.Feature = { type: 'Feature', geometry: { type: 'Point', coordinates: [5, 45] }, properties: {} };

function createOverlay(onFeatureClick?: () => void) {
    return createOverlayLayer({ id: 'test', tileLayer: 'routes', slot: 'search', source: { minZoom: 0 }, layer: () => ({ layerBlendingSpeed: 0 }), onFeatureClick });
}

describe('overlayLayer', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('builds the source and the layer on the first features and fills the layer index it was given', () => {
        const overlay = createOverlay();
        overlay.setFeatures([FEATURE]);
        expect(mapContext.map.source).toHaveBeenCalledWith('source.test', { type: 'geojson', minZoom: 0 });
        expect(mapContext.dataSource.createLayer).toHaveBeenCalledWith('routes');
        expect(mapContext.map.buildLayer).toHaveBeenCalledWith('layer.test', { type: 'vector', source: 'data-source', style: 'decoder', layerBlendingSpeed: 0 });
        expect(mapContext.addLayer).toHaveBeenCalledWith(overlay.layer, 'search');
        expect(mapContext.dataSource.setGeoJSON).toHaveBeenCalledWith(7, { type: 'FeatureCollection', features: [FEATURE] });
    });

    it('keeps its layer when the features change', () => {
        const overlay = createOverlay();
        overlay.setFeatures([FEATURE]);
        overlay.setFeatures([]);
        expect(mapContext.map.buildLayer).toHaveBeenCalledTimes(1);
        expect(mapContext.dataSource.setGeoJSON).toHaveBeenCalledTimes(2);
    });

    it('wires the click handler on the layer', () => {
        const onFeatureClick = vi.fn();
        const overlay = createOverlay(onFeatureClick);
        overlay.build();
        expect(overlay.layer.onFeatureClick).toHaveBeenCalledWith(onFeatureClick);
    });

    it('takes the layer off the map and destroys it once', () => {
        const overlay = createOverlay();
        overlay.setFeatures([FEATURE]);
        const { layer } = overlay;
        overlay.clear();
        overlay.clear();
        expect(mapContext.removeLayer).toHaveBeenCalledTimes(1);
        expect(mapContext.removeLayer).toHaveBeenCalledWith(layer, 'search');
        expect(layer.destroy).toHaveBeenCalledTimes(1);
        expect(mapContext.dataSource.deleteLayer).toHaveBeenCalledWith(7);
        expect(overlay.layer).toBeNull();
    });

    it('builds again after a clear', () => {
        const overlay = createOverlay();
        overlay.setFeatures([FEATURE]);
        overlay.clear();
        overlay.setFeatures([FEATURE]);
        expect(mapContext.map.buildLayer).toHaveBeenCalledTimes(2);
        expect(mapContext.addLayer).toHaveBeenCalledTimes(2);
    });

    it('replaces the layer in place, keeping the source', () => {
        const overlay = createOverlay();
        overlay.build();
        const previous = overlay.layer;
        overlay.rebuildLayer();
        expect(mapContext.replaceLayer).toHaveBeenCalledWith(previous, overlay.layer);
        expect(overlay.layer).not.toBe(previous);
        expect(previous.destroy).toHaveBeenCalledTimes(1);
        expect(mapContext.map.source).toHaveBeenCalledTimes(1);
    });

    it('does nothing to rebuild a layer that is not there', () => {
        createOverlay().rebuildLayer();
        expect(mapContext.replaceLayer).not.toHaveBeenCalled();
    });

    it('forgets a map that is gone without touching it', () => {
        const overlay = createOverlay();
        overlay.build();
        overlay.forget();
        expect(overlay.layer).toBeNull();
        expect(mapContext.removeLayer).not.toHaveBeenCalled();
    });
});
