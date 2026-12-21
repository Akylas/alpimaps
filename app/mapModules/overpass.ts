import type { Point as GeometryPoint } from 'geojson';
import { getDistanceSimple } from '~/helpers/geolib';
import { osmElementTypes } from '~/helpers/osmDetails';
import type { IItem } from '~/models/Item';
import { maxAgeMonth, networkService } from '~/services/NetworkService';
import { clearTimeout, setTimeout } from '~/utils/utils';

// tried in order: the next one starts when the previous failed or is still silent after the hedge delay
const overpassEndpoints = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.openstreetmap.fr/api/interpreter'];
const OVERPASS_HEDGE_DELAY = 1500;
const OVERPASS_MIN_INTERVAL = 300;
const OSM_DETAILS_CACHE_SIZE = 100;

export interface OverpassElement {
    type: string;
    id: number;
    lat?: number;
    lon?: number;
    center?: { lat: number; lon: number };
    tags?: Record<string, string>;
}

export const ignoredOSMKeys = ['source', 'building', 'wall', 'bench', 'shelter_type', 'amenity', 'check_date', 'note', 'comment', 'ele', 'tourism'];

let lastOverpassStart = 0;
let overpassRequestCount = 0;
async function waitOverpassTurn() {
    const now = Date.now();
    const startAt = Math.max(now, lastOverpassStart + OVERPASS_MIN_INTERVAL);
    lastOverpassStart = startAt;
    if (startAt > now) {
        await new Promise((resolve) => setTimeout(resolve, startAt - now));
    }
}

async function overpassRequest(data: string, force: boolean) {
    await waitOverpassTurn();
    const headers = {
        'Cache-Control': networkService.getCacheControl(maxAgeMonth, maxAgeMonth - 1, force),
        'User-Agent': __APP_ID__
    };
    const requestId = ++overpassRequestCount;
    const tags: string[] = [];
    return new Promise<{ elements: OverpassElement[] }>((resolve, reject) => {
        let nextIndex = 0;
        let pending = 0;
        let settled = false;
        let lastError;
        let hedgeTimer;
        const startNext = () => {
            clearTimeout(hedgeTimer);
            if (settled || nextIndex >= overpassEndpoints.length) {
                return;
            }
            const tag = `overpass_${requestId}_${nextIndex}`;
            tags.push(tag);
            pending++;
            networkService
                .request({ url: overpassEndpoints[nextIndex++], method: 'GET', tag, headers, queryParams: { data } })
                .then((result) => {
                    if (!Array.isArray(result?.elements) || /runtime error/.test(result.remark ?? '')) {
                        throw new Error('invalid overpass response');
                    }
                    return result;
                })
                .then(
                    (result) => {
                        if (!settled) {
                            settled = true;
                            clearTimeout(hedgeTimer);
                            networkService.clearRequests(...tags.filter((t) => t !== tag));
                            resolve(result);
                        }
                    },
                    (error) => {
                        pending--;
                        lastError = error;
                        if (settled) {
                            return;
                        }
                        if (nextIndex < overpassEndpoints.length) {
                            startNext();
                        } else if (pending === 0) {
                            settled = true;
                            reject(lastError);
                        }
                    }
                );
            if (nextIndex < overpassEndpoints.length) {
                hedgeTimer = setTimeout(startNext, OVERPASS_HEDGE_DELAY);
            }
        };
        startNext();
    });
}

export function escapeOverpassString(value: string) {
    return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

const osmDetailsCache = new Map<string, Promise<OverpassElement | undefined>>();

async function fetchOSMElement(item: IItem, coordinates: number[], distance: number, force: boolean, idStatement?: string) {
    if (idStatement) {
        const { elements } = await overpassRequest(`[out:json][timeout:10];${idStatement}`, force);
        const element = elements.find((e) => e.tags);
        if (element) {
            return element;
        }
    }
    const name = item.properties.name;
    const around = `(around:${distance},${coordinates[1]},${coordinates[0]})`;
    const nameFilter = name ? `="${escapeOverpassString(name)}"` : '';
    const data = `[out:json][timeout:10];${['way', 'node'].map((type) => `${type}["name"${nameFilter}]${around};out tags center;`).join('')}`;
    const { elements } = await overpassRequest(data, force);
    const matches = name
        ? elements.filter((e) => e.tags && e.tags.name === name)
        : elements
              .filter((e) => e.tags)
              .sort((a, b) => getDistanceSimple(a.center || a, coordinates) - getDistanceSimple(b.center || b, coordinates))
              .sort((a, b) => (a.type === b.type ? 0 : a.type === 'node' ? -1 : 1));
    // TODO: try to find the one with the same class / subclass
    return matches[0];
}

/** the OSM element of an item, looked up once per item (the cache keeps the pending lookup too) */
export async function getOSMElement(item: IItem, mapZoom?: number, force = false) {
    const properties = item.properties;
    const coordinates = (item.geometry as GeometryPoint).coordinates;
    const distance = mapZoom ? Math.max(14 - mapZoom, 1) * 20 : properties.class === 'country' ? 500 : 40;
    const osmType = osmElementTypes[properties.osm_type];
    const osmId = /^\d+$/.test(String(properties.osm_id)) ? properties.osm_id : undefined;
    const key = osmType && osmId ? `${osmType}/${osmId}` : `${coordinates[1]},${coordinates[0]},${distance},${properties.name}`;
    let promise = force ? undefined : osmDetailsCache.get(key);
    if (!promise) {
        promise = fetchOSMElement(item, coordinates, distance, force, osmType && osmId ? `${osmType}(${osmId});out tags center;` : undefined);
        osmDetailsCache.set(key, promise);
        if (osmDetailsCache.size > OSM_DETAILS_CACHE_SIZE) {
            const [oldest] = osmDetailsCache.keys();
            osmDetailsCache.delete(oldest);
        }
        const created = promise;
        created.catch(() => {
            if (osmDetailsCache.get(key) === created) {
                osmDetailsCache.delete(key);
            }
        });
    }
    const result = await promise;
    if (properties.int_name) {
        properties.name_int = properties.int_name;
        delete properties.int_name;
    }
    return result;
}

/** the item's properties an OSM element completes */
export function osmElementProperties(item: IItem, element: { id: number; tags?: Record<string, string> }) {
    const properties: Record<string, any> = {};
    for (const [key, value] of Object.entries(element.tags ?? {})) {
        if (!key.startsWith('addr:') && !ignoredOSMKeys.includes(key) && value !== item.properties?.class) {
            properties[key] = value;
        }
    }
    properties.osmid = element.id;
    return properties;
}
