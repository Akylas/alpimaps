import { Screen } from '@nativescript/core';
import { getBoundsOfDistance, getDistanceSimple, getMetersPerPixel } from '~/helpers/geolib';
import type { IItem } from '~/models/Item';
import { fromPosition } from '~/utils/geo';
import { getMapContext } from './MapModule';

const mapContext = getMapContext();

/** registry ids must be unique */
let localPointId = 0;

function ring(corners: [number, number][]): GeoJSON.Polygon {
    return { type: 'Polygon', coordinates: [[...corners, corners[0]]] };
}

/** the extent of an item as stored: an array, or a string with or without its brackets */
function parseExtent(extent: [number, number, number, number] | string): [number, number, number, number] {
    if (typeof extent === 'string') {
        if (extent[0] !== '[') {
            extent = `[${extent}]`;
        }
        return JSON.parse(extent);
    }
    return extent;
}

/** puts each line after the one whose end is the closest to its start, then joins them */
export function stitchLines(listCoordinates: GeoJSON.Position[][]) {
    const sorted = listCoordinates.slice();
    listCoordinates.forEach((coords, i) => {
        // try to find the current sorted one where the end point is the closest to our start point.
        const start = coords[0];
        let minDist = Number.MAX_SAFE_INTEGER;
        let foundNearest;
        listCoordinates.forEach((s2, j) => {
            if (i === j) {
                return;
            }
            const end = s2[s2.length - 1];
            const distance = getDistanceSimple([start[1], start[0]], [end[1], end[0]]);
            if (distance < minDist) {
                minDist = distance;
                foundNearest = s2;
            }
        });
        if (foundNearest) {
            const index = sorted.indexOf(foundNearest);
            const indexOther = sorted.indexOf(coords);
            if (index !== -1) {
                sorted.splice(index, 1);
                sorted.splice(indexOther, 0, foundNearest);
            }
        }
    });
    return sorted.flat();
}

/**
 * A route in vector tiles is split into many features (per tile): find them all by id and stitch
 * them. The search is bounded by the route extent or the screen, else it scans the world.
 */
export async function getRoutePositions(item: IItem) {
    const layer = item.layer;
    const properties = item.properties;
    const source = layer.child('dataSource');
    const maxZoom = source.get('maxZoom') as number;
    const searchService = mapContext.getMap().object('search', 'search.routePositions', {
        type: 'vectortile',
        layer: layer.id,
        minZoom: maxZoom,
        maxZoom
    });
    const extent = item.properties.extent as any;
    let boundsGeoJSON: GeoJSON.Polygon;
    if (extent) {
        const [west, south, east, north] = parseExtent(extent);
        boundsGeoJSON = ring([
            [west, south],
            [west, north],
            [east, north],
            [east, south]
        ]);
    } else {
        const camera = mapContext.getMap().camera();
        const position = fromPosition(camera.position());
        const mpp = getMetersPerPixel(position, camera.zoom());
        const searchRadius = Math.min(Math.max(mpp * Screen.mainScreen.widthPixels * 2, mpp * Screen.mainScreen.heightPixels * 2), 50000); //meters;
        const bounds = getBoundsOfDistance(position, searchRadius);
        boundsGeoJSON = ring([
            [bounds.northeast.lon, bounds.northeast.lat],
            [bounds.southwest.lon, bounds.northeast.lat],
            [bounds.southwest.lon, bounds.southwest.lat],
            [bounds.northeast.lon, bounds.southwest.lat]
        ]);
    }
    const key = ['route_id', 'osmid', 'id'].find((k) => properties.hasOwnProperty(k));
    const request = mapContext.getMap().object('search', `search.request.route.${++localPointId}`, {
        type: 'request',
        filterExpression: `${key}='${properties[key]}'`,
        geometry: { type: 'geojson', geojson: boundsGeoJSON },
        // a request with a geometry and no projection is refused: ours is lon/lat
        projection: 'EPSG:4326'
    });
    // One geometry per feature, read while the result is alive: the collection dies with the
    // delivery, so nothing here can hand it back.
    const geometries = (await searchService.callAsync('findFeatures', [request.handle], ((collection) =>
        collection.collect((feature) => feature.get('geometryGeoJSON'))))) as unknown as string[];
    request.destroy();
    source.destroy();
    if (!geometries?.length) {
        return null;
    }
    const geojson = { features: geometries.map((geometry) => ({ type: 'Feature', geometry: JSON.parse(geometry) })) } as GeoJSON.FeatureCollection<
        GeoJSON.LineString | GeoJSON.MultiLineString
    >;
    const listCoordinates: GeoJSON.Position[][] = [];
    geojson.features.forEach((feature) => {
        if (feature.geometry.type === 'MultiLineString') {
            listCoordinates.push(...feature.geometry.coordinates);
        } else {
            listCoordinates.push(feature.geometry.coordinates);
        }
    });
    return {
        type: 'LineString' as any,
        coordinates: stitchLines(listCoordinates)
    };
}
