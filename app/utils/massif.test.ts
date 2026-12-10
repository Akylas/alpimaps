import { describe, expect, it, vi } from 'vitest';

vi.mock('@nativescript/core', () => ({
    ApplicationSettings: {
        getString: (_key: string, fallback: string) => fallback,
        getBoolean: (_key: string, fallback: boolean) => fallback,
        getNumber: (_key: string, fallback: number) => fallback,
        setString: vi.fn(),
        setBoolean: vi.fn(),
        setNumber: vi.fn(),
        remove: vi.fn()
    }
}));

const { einkColorParameters, einkInkParameters, innerStyleFor } = await import('./massif');

// Massif's own tables: the colored badge fills of the other variants, and the e-ink fills the app recolors
const TABLES: Record<string, { default: Record<string, string> }> = require('@massif-maps/styles/cartocss-iconfont/project.json').styleparameters;
const EINK_TABLES = ['poi-icon-background-fill-eink', 'poi-icon-background-fill-eink-subclass', 'poi-icon-background-fill-eink-shelter_type'];
const WHITE = '#ffffff';

function einkDefaults() {
    return Object.fromEntries(EINK_TABLES.flatMap((table) => Object.entries(TABLES[table].default).map(([name, color]) => [`${table}.${name}`, color])));
}

// the badge fills, apart from the peak sprites of the same call
const badges = (enabled: boolean) => Object.fromEntries(Object.entries(einkColorParameters(enabled)).filter(([key]) => key.startsWith('poi-icon-background-fill-eink')));

describe('einkColorParameters', () => {
    it('only sets entries of the e-ink badge fill tables, each one Massif has', () => {
        const defaults = einkDefaults();
        const keys = Object.keys(badges(true));
        expect(keys.length).toBeGreaterThan(0);
        for (const key of keys) {
            expect(defaults[key], `${key} is not an entry of the e-ink fill tables`).toBeDefined();
        }
    });

    it('colors every class the other variants color, but the slate ones', () => {
        const params = badges(true);
        const SLATE = '#7594a3';
        for (const table of ['poi-icon-background-fill', 'poi-icon-background-fill-subclass', 'poi-icon-background-fill-shelter_type']) {
            for (const [name, color] of Object.entries(TABLES[table].default)) {
                const key = table.replace('-fill', '-fill-eink') + '.' + name;
                if (color === 'transparent') {
                    expect(params[key], key).toBe('transparent');
                } else if (color === SLATE) {
                    expect(params[key], key).toBe(WHITE);
                } else {
                    expect(params[key], key).toMatch(/^#[0-9a-f]{6}$/);
                    expect(params[key], key).not.toBe(WHITE);
                }
            }
        }
    });

    it('gives classes of one color the same tint, and keeps the glyph readable on it', () => {
        const params = badges(true);
        expect(params['poi-icon-background-fill-eink.bakery']).toBe(params['poi-icon-background-fill-eink.cafe']);
        expect(params['poi-icon-background-fill-eink.bakery']).not.toBe(params['poi-icon-background-fill-eink.hospital']);
        for (const color of Object.values(params)) {
            if (color !== WHITE && color !== 'transparent') {
                // the black glyph and ring stay on it: a tint is light, whatever its hue
                const [red, green, blue] = [1, 3, 5].map((index) => parseInt(color.slice(index, index + 2), 16));
                expect(0.2126 * red + 0.7152 * green + 0.0722 * blue, color).toBeGreaterThan(150);
            }
        }
    });

    it('is off: the black and white badges Massif ships', () => {
        const defaults = einkDefaults();
        const params = badges(false);
        expect(Object.keys(params).length).toBeGreaterThan(0);
        expect(Object.keys(params)).toEqual(Object.keys(badges(true)));
        for (const [key, color] of Object.entries(params)) {
            expect(color, key).toBe(defaults[key]);
        }
    });
});

describe('innerStyleFor', () => {
    it('draws the route and the lenses in black on the e-ink look', () => {
        expect(innerStyleFor('eink', false)).toBe('eink');
    });

    it('draws them in color on the e-ink look with eink_color', () => {
        expect(innerStyleFor('eink', true)).toBe('voyager');
    });

    it('draws them in color on the other looks, eink_color or not', () => {
        for (const variant of ['streets', 'outdoor', 'topo', 'hybrid', null]) {
            expect(innerStyleFor(variant, false)).toBe('voyager');
            expect(innerStyleFor(variant, true)).toBe('voyager');
        }
    });
});

function luminance(hex: string) {
    const [red, green, blue] = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255).map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}
function contrast(first: string, second: string) {
    const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
    return (light + 0.05) / (dark + 0.05);
}

describe('einkInkParameters', () => {
    const ink = einkInkParameters();

    it('inks every class the badges tint, in the tables the style reads', () => {
        const tinted = badges(true);
        for (const [key, tint] of Object.entries(tinted)) {
            if (tint === WHITE || tint === 'transparent') {
                continue;
            }
            const inkKey = key.replace('poi-icon-background-fill-eink', 'poi-eink-ink');
            expect(ink[inkKey], inkKey).toMatch(/^#[0-9a-f]{6}$/);
            // a glyph or a name on its own badge, and on the white halo of a label with none
            expect(contrast(ink[inkKey], tint), `${inkKey} on its badge`).toBeGreaterThanOrEqual(4.5);
            expect(contrast(ink[inkKey], WHITE), `${inkKey} on the halo`).toBeGreaterThanOrEqual(4.5);
        }
        expect(Object.keys(ink).every((key) => key.startsWith('poi-eink-ink'))).toBe(true);
    });

    it('leaves the classes with no badge tint to the black of the style', () => {
        expect(ink['poi-eink-ink.information']).toBeUndefined();
        expect(ink['poi-eink-ink-subclass.viewpoint']).toBeUndefined();
    });
});

describe('the peaks of einkColorParameters', () => {
    it('draws peaks, volcanoes and saddles with a colored sprite, and the mono ones when off', () => {
        const on = einkColorParameters(true);
        const off = einkColorParameters(false);
        for (const table of ['peak-outdoor-t1', 'peak-outdoor-minor-t1']) {
            for (const name of ['peak', 'volcano']) {
                expect(on[`${table}.${name}`]).toBe('icons/peak-eink-color.png');
                expect(off[`${table}.${name}`]).toBe('icons/peak-mono.png');
            }
            expect(on[`${table}.saddle`]).toBe('icons/saddle-eink-color.png');
            expect(off[`${table}.saddle`]).toBe('icons/saddle-mono.png');
        }
    });
});
