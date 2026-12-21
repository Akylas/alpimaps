import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => vi.stubGlobal('DEV_LOG', false));
const settings = vi.hoisted(() => new Map<string, string | number | boolean>());
vi.mock('@nativescript/core', () => {
    // the color the tests need: hex in, argb and channels out
    class Color {
        argb: number;
        r: number;
        g: number;
        b: number;
        constructor(arg: string | number) {
            const hex = typeof arg === 'string' ? arg.replace('#', '') : (arg >>> 0).toString(16).padStart(8, '0').slice(2);
            this.r = parseInt(hex.slice(0, 2), 16);
            this.g = parseInt(hex.slice(2, 4), 16);
            this.b = parseInt(hex.slice(4, 6), 16);
            this.argb = ((0xff << 24) | (this.r << 16) | (this.g << 8) | this.b) >>> 0;
        }
        get hex() {
            return '#' + (this.argb & 0xffffff).toString(16).padStart(6, '0');
        }
    }
    return {
        Color,
        ApplicationSettings: {
            hasKey: (key: string) => settings.has(key),
            getString: (key: string, fallback: string) => (settings.has(key) ? (settings.get(key) as string) : fallback),
            getNumber: (key: string, fallback: number) => (settings.has(key) ? (settings.get(key) as number) : fallback),
            getBoolean: (key: string, fallback: boolean) => (settings.has(key) ? (settings.get(key) as boolean) : fallback)
        }
    };
});

const { HILLSHADE_OPTIONS, SLOPE_STEPS, applyHillshadeSettings, getSlopeHillshadeShader, hillshadeStyleParameters, illuminationVector } = await import('./hillshade');
const { writeLayerOption } = await import('./layerOptions');

beforeEach(() => settings.clear());

function fakeLayer() {
    const applied: Record<string, unknown>[] = [];
    const sets: [string, unknown][] = [];
    return { applied, sets, apply: (values) => applied.push(values), set: (key: string, value: unknown) => sets.push([key, value]) } as any;
}

describe('illumination', () => {
    it('is a unit vector in the horizontal plane around a fixed altitude', () => {
        const [x, y, z] = illuminationVector(0);
        expect(x).toBeCloseTo(0);
        expect(y).toBeCloseTo(1);
        expect(z).toBeCloseTo(-Math.SQRT1_2);
        expect(illuminationVector(90)[0]).toBeCloseTo(1);
    });
    it('is read back as the angle it was written from, within 0..359', () => {
        const back = HILLSHADE_OPTIONS.illuminationDirection.transformBack;
        for (const degrees of [0, 45, 143, 270, 359]) {
            expect(back(illuminationVector(degrees))).toBe(degrees);
        }
        expect(back({ x: 0, y: -1 })).toBe(180);
        // 360 would throw a slider: it wraps to 0
        expect(back([0, 1, 0])).toBe(0);
    });
});

describe('writeLayerOption', () => {
    it('sets the option of the same name through its transform', () => {
        const layer = fakeLayer();
        writeLayerOption(layer, 'illuminationDirection', HILLSHADE_OPTIONS.illuminationDirection, 90);
        expect(layer.sets).toHaveLength(1);
        expect(layer.sets[0][0]).toBe('illuminationDirection');
        expect((layer.sets[0][1] as number[])[0]).toBeCloseTo(1);
    });
    it('lets an option write itself when it is no property of the layer', () => {
        const layer = fakeLayer();
        layer.get = () => [3, 20];
        writeLayerOption(layer, 'minVisibleZoom', HILLSHADE_OPTIONS.minVisibleZoom, 5);
        expect(layer.sets).toEqual([['visibleZoomRange', [5, 20]]]);
    });
});

describe('hillshadeStyleParameters', () => {
    it('leaves the style its own value for what was never set', () => {
        const parameters = hillshadeStyleParameters('Hillshade', false);
        expect(parameters.hillshade_method).toBe('auto');
        expect(parameters.hillshade_highlight_color).toBe('auto');
        expect(parameters.hillshade_contrast).toBe('-1');
        expect(parameters.hillshade_height_scale).toBe('-1');
    });
    it('carries what was set, a color or a method as lower case text', () => {
        settings.set('Hillshade_hillshadeMethod', 'MULTIDIRECTIONAL');
        settings.set('Hillshade_shadowColor', '#AABBCC');
        settings.set('Hillshade_contrast', 0.7);
        const parameters = hillshadeStyleParameters('Hillshade', false);
        expect(parameters.hillshade_method).toBe('multidirectional');
        expect(parameters.hillshade_shadow_color).toBe('#aabbcc');
        expect(parameters.hillshade_contrast).toBe('0.7');
    });
    it('uses a true-scale normal map in slope mode, whatever was set', () => {
        settings.set('Hillshade_heightScale', 0.2);
        expect(hillshadeStyleParameters('Hillshade', true).hillshade_height_scale).toBe('1');
        expect(hillshadeStyleParameters('Hillshade', false).hillshade_height_scale).toBe('0.2');
    });
});

describe('applyHillshadeSettings', () => {
    it('hides a layer at no opacity and reads the filter mode from the settings', () => {
        settings.set('DEM_opacity', 0);
        settings.set('DEM_tileFilterMode', 'nearest');
        const layer = fakeLayer();
        applyHillshadeSettings(layer, 'DEM', false);
        expect(layer.applied[0]).toMatchObject({ opacity: 0, visible: false, tileFilterMode: 'RASTER_TILE_FILTER_MODE_NEAREST', visibleZoomRange: [0, 24] });
        expect(layer.sets).toEqual([['terrainPaintEnabled', false]]);
    });
    it('leaves what the style carries to the style when the layer is woven', () => {
        const stacked = fakeLayer();
        applyHillshadeSettings(stacked, 'DEM', true);
        expect(stacked.applied).toHaveLength(2);
        expect(stacked.applied[1]).toMatchObject({ hillshadeMethod: 'IGOR', contrast: 0.5, heightScale: 0.2 });
        const woven = fakeLayer();
        applyHillshadeSettings(woven, 'DEM', true, true);
        expect(woven.applied).toHaveLength(1);
    });
    it('only sets a zoom level bias that was set', () => {
        const layer = fakeLayer();
        applyHillshadeSettings(layer, 'DEM', true);
        expect(layer.sets.map(([key]) => key)).toEqual(['terrainPaintEnabled']);
        settings.set('DEM_zoomLevelBias', 1.5);
        const biased = fakeLayer();
        applyHillshadeSettings(biased, 'DEM', true);
        expect(biased.sets).toContainEqual(['zoomLevelBias', 1.5]);
    });
});

describe('the slope shader', () => {
    it('tests the steepest step first, so it is the one a slope past it gets', () => {
        const shader = getSlopeHillshadeShader();
        const positions = SLOPE_STEPS.map((step) => shader.indexOf(`slope >= ${step.toFixed(1)}`));
        expect(positions.every((position) => position >= 0)).toBe(true);
        expect([...positions].sort((a, b) => b - a)).toEqual(positions);
    });
});
