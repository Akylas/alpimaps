import { ImageSource } from '@nativescript/core';
import type { FeatureCollection, LineString } from 'geojson';
import type { IItem } from '~/models/Item';
import { JSONtoXML } from '~/utils/gpx';

export async function itemsAsGeoJSON(items: IItem[], { withAnalysis = false } = {}) {
    const features = [];
    for (let index = 0; index < items.length; index++) {
        const item = items[index];
        // const { id, image_path, profile, layer, onMap, ...toShare } = item;

        const itemIsRoute = !!item.route;
        const toShare = {
            type: 'Feature',
            properties: {
                ...item.properties,
                stats: item.stats,
                type: item.type,
                instructions: item.instructions,
                groups: item.groups,
                route: item.route,
                profile: item.profile,
                analysis: withAnalysis ? item.analysis : undefined
            },
            geometry: item.geometry
        };
        toShare.type = 'Feature';
        if (itemIsRoute && item.profile) {
            (item.geometry as LineString).coordinates.forEach((c, index) => {
                const d = item.profile.data[index];
                if (c.length === 2) {
                    c.push(d.a);
                }
            });
        }
        DEV_LOG && console.log('shareItemsAsGeoJSON', JSON.stringify(toShare));
        // in case of routes the image will be created on import
        if (!itemIsRoute && item.image_path) {
            toShare.properties['image'] = await (await ImageSource.fromFile(item.image_path)).toBase64StringAsync('jpg');
        }
        features.push(toShare);
    }
    return { type: 'FeatureCollection', features } as FeatureCollection;
}
export async function itemsAsGPX(items: IItem[], name = 'items') {
    // all items are routes!
    const mapBounds = {
        northeast: {
            lat: Number.MAX_SAFE_INTEGER,
            lon: Number.MAX_SAFE_INTEGER
        },
        southwest: {
            lat: -Number.MAX_SAFE_INTEGER,
            lon: -Number.MAX_SAFE_INTEGER
        }
    } as any as IMapBounds;
    const tracks = [];
    items.forEach((item) => {
        const bounds = item.properties.zoomBounds;
        if (bounds.northeast.lon < mapBounds.northeast.lon) {
            mapBounds.northeast.lon = bounds.northeast.lon;
        }
        if (bounds.southwest.lon > mapBounds.southwest.lon) {
            mapBounds.southwest.lon = bounds.southwest.lon;
        }
        if (bounds.northeast.lat < mapBounds.northeast.lat) {
            mapBounds.northeast.lat = bounds.northeast.lat;
        }
        if (bounds.southwest.lat > mapBounds.southwest.lat) {
            mapBounds.southwest.lat = bounds.southwest.lat;
        }
        const profile = item.profile?.data;
        tracks.push({
            trkseg: (item.geometry as GeoJSON.LineString).coordinates.map((l, index) => {
                const trkpt = {
                    trkpt: {
                        _attrs: {
                            lat: Math.round(l[1] * 1000000) / 1000000,
                            lon: Math.round(l[0] * 1000000) / 1000000
                        }
                    }
                } as any;
                if (profile) {
                    trkpt.trkpt.ele = profile?.[index].a;
                    trkpt.trkpt.grade = profile?.[index].g;
                }
                return trkpt;
            })
        });
    });
    const gpx = JSONtoXML({
        gpx: {
            _attrs: {
                version: '1.1',
                xmlns: 'http://www.topografix.com/GPX/1/1',
                'xmlns:xsi': 'http://www.w3.org/2001/XMLSchema-instance',
                'xsi:schemaLocation':
                    'http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd http://www.garmin.com/xmlschemas/GpxExtensions/v3 http://www.garmin.com/xmlschemas/GpxExtensionsv3.xsd http://www.garmin.com/xmlschemas/TrackPointExtension/v1 https://www8.garmin.com/xmlschemas/TrackPointExtensionv1.xsd',
                creator: 'AlpiMaps',
                'xmlns:gpxx': 'http://www.garmin.com/xmlschemas/GpxExtensions/v3',
                'xmlns:gpxtpx': 'http://www.garmin.com/xmlschemas/TrackPointExtension/v1'
            },
            metadata: {
                name,
                bounds: {
                    minlat: Math.round(mapBounds.southwest.lat * 1000000) / 1000000,
                    minlon: Math.round(mapBounds.southwest.lon * 1000000) / 1000000,
                    maxlat: Math.round(mapBounds.northeast.lat * 1000000) / 1000000,
                    maxlon: Math.round(mapBounds.northeast.lon * 1000000) / 1000000
                },
                copyright: {
                    author: 'AlpiMaps',
                    year: 2021
                }
            },
            trk: tracks
        }
    });
    return gpx;
}
