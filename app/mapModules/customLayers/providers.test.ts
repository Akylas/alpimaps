import { describe, expect, it } from 'vitest';
import type { Provider } from '~/data/tilesources';
import { buildProvider, httpSourceSpec, isOverlayProvider, isVectorUrl, panoramaProvider, templateString, tokenReplacement } from './providers';

const table: { [k: string]: Provider } = {
    OpenStreetMap: {
        url: 'https://{s}.tile.example.org/{z}/{x}/{y}.png',
        attribution: '&copy; OSM',
        sourceOptions: { maxZoom: 19 }
    },
    Streets: {
        url: 'https://tiles.example.org/{variant}/{z}/{x}/{y}.png',
        attribution: 'Maps by {attribution.OpenStreetMap}',
        urlOptions: { variant: 'plain' },
        legend: 'https://example.org/legend/{variant}.png',
        variants: {
            night: 'dark',
            terrain: { url: 'https://terrain.example.org/{z}/{x}/{y}.png', sourceOptions: { maxZoom: 12 }, layerOptions: { opacity: 0.5 }, attribution: 'terrain' },
            plainstyle: { urlOptions: { variant: 'plainstyle' } }
        }
    },
    NeedsVariant: {
        url: 'https://tiles.example.org/{variant}/{z}.png'
    },
    Dem: { url: 'https://dem.example.org/{z}/{x}/{y}.png', hillshade: true, terrarium: true },
    NoUrl: {}
};

describe('templateString', () => {
    it('replaces what the data has and leaves the rest', () => {
        expect(templateString('a/{z}/{x}/{y}', { z: 3, x: 4 })).toBe('a/3/4/{y}');
    });
});

describe('isVectorUrl', () => {
    it('tells mvt and pbf tiles from the others', () => {
        expect(isVectorUrl('https://a/{z}/{x}/{y}.mvt')).toBe(true);
        expect(isVectorUrl('https://a/{z}/{x}/{y}.pbf?token=1')).toBe(true);
        expect(isVectorUrl('https://a/{z}/{x}/{y}.png')).toBe(false);
    });
});

describe('tokenReplacement', () => {
    it('completes the host given for americana, once', () => {
        expect(tokenReplacement('americanaosm', 'https://tile.example.org')).toBe('https://tile.example.org/planet/{z}/{x}/{y}.mvt');
        expect(tokenReplacement('americanaosm', 'https://t/{z}/{x}/{y}.mvt')).toBe('https://t/{z}/{x}/{y}.mvt');
    });
    it('takes any other token as it is', () => {
        expect(tokenReplacement('maptiler', 'abc')).toBe('abc');
    });
});

describe('buildProvider', () => {
    it('names and ids the provider, with the zoom range it was given', () => {
        const provider = buildProvider('OpenStreetMap', table);
        expect(provider).toMatchObject({ name: 'OpenStreetMap', id: 'openstreetmap', attribution: '&copy; OSM' });
        expect(provider.sourceOptions).toEqual({ minZoom: 0, maxZoom: 19 });
        expect(buildProvider('Dem', table).sourceOptions).toEqual({ minZoom: 0, maxZoom: 22 });
    });
    it('templates the url and the legend with the url options', () => {
        const provider = buildProvider('Streets', table);
        expect(provider.url).toBe('https://tiles.example.org/plain/{z}/{x}/{y}.png');
        expect(provider.legend).toBe('https://example.org/legend/plain.png');
    });
    it('gives a variant given as a string to the url, over the default one', () => {
        const provider = buildProvider('Streets.night', table);
        expect(provider).toMatchObject({ name: 'Streets night', id: 'streets.night' });
        // the string is the variant, but what the provider already carries wins
        expect(provider.url).toBe('https://tiles.example.org/plain/{z}/{x}/{y}.png');
        expect(buildProvider('NeedsVariant.x', table)).toBeUndefined();
    });
    it('lets a variant override the url, the options and the attribution', () => {
        const provider = buildProvider('Streets.terrain', table);
        expect(provider.url).toBe('https://terrain.example.org/{z}/{x}/{y}.png');
        expect(provider.sourceOptions.maxZoom).toBe(12);
        expect(provider.layerOptions).toEqual({ opacity: 0.5 });
        // the variant's name only fills the url option the provider has none of
        expect(provider.urlOptions.variant).toBe('plain');
        expect(provider.attribution).toBe('terrain');
        const named = buildProvider('Plain.x', { Plain: { url: 'https://p/{variant}', variants: { x: { url: 'https://x/{variant}' } } } });
        expect(named.urlOptions).toEqual({ variant: 'x' });
        expect(named.url).toBe('https://x/x');
    });
    it('fills the attribution of another provider in', () => {
        expect(buildProvider('Streets', table).attribution).toBe('Maps by &copy; OSM');
    });
    it('has no provider whose url still wants a variant, or has no url', () => {
        expect(buildProvider('NeedsVariant', table)).toBeUndefined();
        expect(buildProvider('NoUrl', table)).toBeUndefined();
    });
    it('keeps a dem as a hillshade', () => {
        expect(buildProvider('Dem', table)).toMatchObject({ hillshade: true, terrarium: true });
        expect(buildProvider('OpenStreetMap', table).hillshade).toBeUndefined();
    });
    it('throws for what does not exist', () => {
        expect(() => buildProvider('Nope', table)).toThrow('No such provider (Nope)');
        expect(() => buildProvider('Streets.nope', table)).toThrow('No such variant of Streets (nope)');
    });
});

describe('isOverlayProvider', () => {
    it('is one when asked, or when it is drawn translucent', () => {
        expect(isOverlayProvider({ isOverlay: true })).toBe(true);
        expect(isOverlayProvider({ layerOptions: { opacity: 0.5 } })).toBe(true);
        expect(isOverlayProvider({ layerOptions: { opacity: 1 } })).toBe(false);
        expect(isOverlayProvider({})).toBe(false);
    });
});

describe('panoramaProvider', () => {
    it('caches, caps the zoom of the panorama imagery and takes no overzoom', () => {
        const provider = panoramaProvider({ id: 'x', sourceOptions: { maxZoom: 22 }, layerOptions: { opacity: 1 }, cacheable: false });
        expect(provider.cacheable).toBe(true);
        expect(provider.sourceOptions.maxZoom).toBe(17);
        expect(provider.layerOptions).toEqual({ opacity: 1, maxOverzoomLevel: 0 });
        expect(panoramaProvider({ sourceOptions: { maxZoom: 12 } }).sourceOptions.maxZoom).toBe(12);
        expect(panoramaProvider({}).sourceOptions.maxZoom).toBe(17);
    });
});

describe('httpSourceSpec', () => {
    it('is the http source of the url with the options of the provider', () => {
        expect(httpSourceSpec('https://a/{z}', { minZoom: 2, maxZoom: 12 })).toEqual({ type: 'http', url: 'https://a/{z}', minZoom: 2, maxZoom: 12 });
        expect(httpSourceSpec('https://a/{z}', undefined)).toEqual({ type: 'http', url: 'https://a/{z}' });
    });
    it('spells the headers the way the SDK does', () => {
        const spec = httpSourceSpec('u', { httpHeaders: { Referer: 'r' } });
        expect(spec.HTTPHeaders).toEqual({ Referer: 'r' });
        expect(spec).not.toHaveProperty('httpHeaders');
    });
    it('takes subdomains as a list, whatever way they are written', () => {
        expect(httpSourceSpec('u', { subdomains: 'abc' }).subdomains).toEqual(['a', 'b', 'c']);
        expect(httpSourceSpec('u', { subdomains: ['x', 'y'] }).subdomains).toEqual(['x', 'y']);
    });
    it('carries the DEM encoding as meta data', () => {
        const spec = httpSourceSpec('u', { encoding: 'terrarium' });
        expect(spec.metaData).toEqual({ dem_encoding: 'terrarium' });
        expect(spec).not.toHaveProperty('encoding');
    });
});
