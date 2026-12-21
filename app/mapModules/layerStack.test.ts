import { describe, expect, it, vi } from 'vitest';
import { LayerStack } from './layerStack';

function fakeMap() {
    return { add: vi.fn(), removeLayer: vi.fn() };
}

describe('LayerStack', () => {
    it('keeps the layers in the order of their type, whatever the order they are added in', () => {
        const stack = new LayerStack(() => fakeMap() as never);
        const items = {} as never;
        const base = {} as never;
        stack.addLayer(items, 'items');
        stack.addLayer(base, 'map');
        expect(stack.getLayers().map((added) => added.layerId)).toEqual(['map', 'items']);
    });

    it('forgets the layers of a map that is gone, so they can be added to the next one', () => {
        const map = fakeMap();
        const stack = new LayerStack(() => map as never);
        const layer = {} as never;
        stack.addLayer(layer, 'items');
        stack.addLayer(layer, 'items');
        expect(map.add).toHaveBeenCalledTimes(1);

        stack.clear();
        expect(stack.getLayers()).toEqual([]);
        stack.addLayer(layer, 'items');
        expect(map.add).toHaveBeenCalledTimes(2);
    });
});
