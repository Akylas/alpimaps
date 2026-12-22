import { describe, expect, it, vi } from 'vitest';

// webpack DefinePlugin global
vi.stubGlobal('DEV_LOG', false);
vi.mock('@nativescript/core', () => ({
    ImageSource: { fromFile: async (path: string) => ({ toBase64StringAsync: async (format: string) => `base64:${path}:${format}` }) }
}));
// the document the exporter builds, before it becomes XML
vi.mock('~/utils/gpx', () => ({ JSONtoXML: (document: unknown) => document }));

const { itemsAsGPX, itemsAsGeoJSON } = await import('./itemsExport');

const bounds = (south: number, west: number, north: number, east: number) => ({ southwest: { lat: south, lon: west }, northeast: { lat: north, lon: east } });

function route(coordinates: number[][], extra: Record<string, any> = {}) {
    return { geometry: { type: 'LineString', coordinates }, properties: { name: 'loop', zoomBounds: bounds(45, 5, 46, 6) }, route: { type: 'pedestrian' }, ...extra } as any;
}

describe('itemsAsGeoJSON', () => {
    it('shares an item as a feature with what is not in its properties, the analysis only when asked', async () => {
        const item = route([[5, 45]], { type: 'pedestrian', groups: ['gpx'], analysis: { id: 'a' }, stats: { distance: 1 } });
        const withoutAnalysis = await itemsAsGeoJSON([item]);
        expect(withoutAnalysis.features[0]).toMatchObject({
            type: 'Feature',
            geometry: item.geometry,
            properties: { name: 'loop', type: 'pedestrian', groups: ['gpx'], route: { type: 'pedestrian' }, stats: { distance: 1 }, analysis: undefined }
        });
        expect((await itemsAsGeoJSON([item], { withAnalysis: true })).features[0].properties.analysis).toEqual({ id: 'a' });
    });

    it('adds the elevation of the profile to a route positions that have none', async () => {
        const item = route(
            [
                [5, 45],
                [5.1, 45.1, 700]
            ],
            { profile: { data: [{ a: 650 }, { a: 999 }] } }
        );
        await itemsAsGeoJSON([item]);
        expect(item.geometry.coordinates).toEqual([
            [5, 45, 650],
            [5.1, 45.1, 700]
        ]);
    });

    it('embeds the picture of a place, but not the one of a route (made on import)', async () => {
        const place = { geometry: { type: 'Point', coordinates: [5, 45] }, properties: { name: 'hut' }, image_path: '/img/a.jpg' } as any;
        const result = await itemsAsGeoJSON([place, route([[5, 45]], { image_path: '/img/b.jpg' })]);
        expect(result.features[0].properties.image).toBe('base64:/img/a.jpg:jpg');
        expect(result.features[1].properties.image).toBeUndefined();
    });
});

describe('itemsAsGPX', () => {
    it('writes a track with the elevation and grade of the profile, positions rounded to 6 digits', async () => {
        const item = route(
            [
                [5.12345678, 45.12345678],
                [5.2, 45.2]
            ],
            {
                profile: {
                    data: [
                        { a: 650, g: 2 },
                        { a: 700, g: -1 }
                    ]
                }
            }
        );
        const document = (await itemsAsGPX([item], 'my loop')) as any;
        expect(document.gpx.metadata.name).toBe('my loop');
        expect(document.gpx.trk).toEqual([
            {
                trkseg: [
                    { trkpt: { _attrs: { lat: 45.123457, lon: 5.123457 }, ele: 650, grade: 2 } },
                    { trkpt: { _attrs: { lat: 45.2, lon: 5.2 }, ele: 700, grade: -1 } }
                ]
            }
        ]);
    });

    it('has no elevation when the item has no profile', async () => {
        const document = (await itemsAsGPX([route([[5, 45]])])) as any;
        expect(document.gpx.trk[0].trkseg[0].trkpt).toEqual({ _attrs: { lat: 45, lon: 5 } });
    });
});
