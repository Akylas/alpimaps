import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// webpack DefinePlugin globals
vi.stubGlobal('DEV_LOG', false);
vi.stubGlobal('__APP_ID__', 'test.app');

const request = vi.fn();
vi.mock('~/services/NetworkService', () => ({
    maxAgeMonth: 1000,
    networkService: { request: (...args: unknown[]) => request(...args), getCacheControl: () => 'cache', clearRequests: vi.fn() }
}));
vi.mock('~/helpers/osmDetails', () => ({ osmElementTypes: { N: 'node', W: 'way' } }));
vi.mock('~/helpers/geolib', () => ({
    // [lat, lon] arrays or { lat, lon }: enough for an ordering by distance
    getDistanceSimple: (start, end) => {
        const [startLat, startLon] = Array.isArray(start) ? start : [start.lat, start.lon];
        const [endLat, endLon] = Array.isArray(end) ? end : [end.lat, end.lon];
        return Math.hypot(startLat - endLat, startLon - endLon);
    }
}));
vi.mock('~/utils/utils', () => ({
    setTimeout: (callback: () => void, delay: number) => globalThis.setTimeout(callback, delay),
    clearTimeout: (timer: unknown) => globalThis.clearTimeout(timer as number)
}));

const { escapeOverpassString, getOSMElement, osmElementProperties } = await import('./overpass');

// the module waits between requests: run the clock while the lookup is pending
async function lookup(...args: Parameters<typeof getOSMElement>) {
    const outcome = getOSMElement(...args).then(
        (value) => ({ value }),
        (error) => ({ error })
    );
    await vi.advanceTimersByTimeAsync(60000);
    return outcome;
}

const requestedData = (call: number) => request.mock.calls[call][0].queryParams.data as string;

function placeItem(properties: Record<string, any>, coordinates = [5, 45]) {
    return { properties, geometry: { type: 'Point', coordinates } } as any;
}

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    request.mockReset();
});
afterEach(() => {
    vi.useRealTimers();
});

describe('escapeOverpassString', () => {
    it('escapes what would end the quoted string or the line', () => {
        expect(escapeOverpassString('say "hi"\\\nbye')).toBe('say \\"hi\\"\\\\\\nbye');
    });
});

describe('osmElementProperties', () => {
    it('keeps the tags an item does not already have, and the element id', () => {
        const item = placeItem({ class: 'cafe' });
        const properties = osmElementProperties(item, {
            id: 42,
            tags: { 'addr:city': 'Grenoble', amenity: 'cafe', cuisine: 'coffee', opening_hours: 'Mo-Fr 08:00-18:00', note: 'x', shop: 'cafe' }
        });
        expect(properties).toEqual({ cuisine: 'coffee', opening_hours: 'Mo-Fr 08:00-18:00', osmid: 42 });
    });
});

describe('getOSMElement', () => {
    it('asks for the element by its id, then does not ask again', async () => {
        request.mockResolvedValue({ elements: [{ type: 'node', id: 1001, tags: { name: 'Hut' } }] });
        const item = placeItem({ osm_type: 'N', osm_id: 1001, name: 'Hut' });
        expect(await lookup(item)).toEqual({ value: { type: 'node', id: 1001, tags: { name: 'Hut' } } });
        expect(requestedData(0)).toBe('[out:json][timeout:10];node(1001);out tags center;');
        await lookup(item);
        expect(request).toHaveBeenCalledTimes(1);
        await lookup(item, undefined, true);
        expect(request).toHaveBeenCalledTimes(2);
    });

    it('searches around the position, by name, when the id gives no tagged element', async () => {
        request.mockResolvedValueOnce({ elements: [{ type: 'node', id: 2002 }] });
        request.mockResolvedValueOnce({
            elements: [
                { type: 'way', id: 7, tags: { name: 'Other' } },
                { type: 'way', id: 8, tags: { name: 'Le "Refuge"' } }
            ]
        });
        const result = await lookup(placeItem({ osm_type: 'N', osm_id: 2002, name: 'Le "Refuge"' }, [6, 46]), 10);
        expect(result).toEqual({ value: { type: 'way', id: 8, tags: { name: 'Le "Refuge"' } } });
        expect(requestedData(1)).toBe('[out:json][timeout:10];way["name"="Le \\"Refuge\\""](around:80,46,6);out tags center;node["name"="Le \\"Refuge\\""](around:80,46,6);out tags center;');
    });

    it('takes the nearest node of an item without a name', async () => {
        request.mockResolvedValue({
            elements: [
                { type: 'way', id: 1, tags: { a: '1' }, center: { lat: 46.0001, lon: 6 } },
                { type: 'node', id: 2, tags: { a: '1' }, lat: 46.001, lon: 6 },
                { type: 'node', id: 3, tags: { a: '1' }, lat: 46.0005, lon: 6 },
                { type: 'node', id: 4 }
            ]
        });
        const result = await lookup(placeItem({}, [6, 46]));
        expect(result).toMatchObject({ value: { id: 3 } });
        expect(requestedData(0)).toContain('way["name"](around:40,46,6)');
    });

    it('forgets a lookup that failed, so the next one asks again', async () => {
        request.mockRejectedValue(new Error('down'));
        const item = placeItem({ osm_type: 'W', osm_id: 3003 });
        expect(await lookup(item)).toHaveProperty('error');
        request.mockReset();
        request.mockResolvedValue({ elements: [{ type: 'way', id: 3003, tags: { a: '1' } }] });
        expect(await lookup(item)).toMatchObject({ value: { id: 3003 } });
    });

    it('moves int_name to name_int on the item', async () => {
        request.mockResolvedValue({ elements: [{ type: 'node', id: 4004, tags: { a: '1' } }] });
        const item = placeItem({ osm_type: 'N', osm_id: 4004, int_name: 'Alps' });
        await lookup(item);
        expect(item.properties).toEqual({ osm_type: 'N', osm_id: 4004, name_int: 'Alps' });
    });
});
