import type { MapPos } from '~/utils/geo';

/** Decodes an encoded polyline of `precision` digits. A plain module: a worker uses it. */
export function decompress(encoded: string, precision: number) {
    precision = Math.pow(10, -precision);
    let index = 0,
        lat = 0,
        lng = 0;
    const len = encoded.length,
        array: MapPos[] = [];
    while (index < len) {
        let b,
            shift = 0,
            result = 0;
        do {
            b = encoded.charCodeAt(index++) - 63;
            result |= (b & 0x1f) << shift;
            shift += 5;
        } while (b >= 0x20);
        const dlat = result & 1 ? ~(result >> 1) : result >> 1;
        lat += dlat;
        shift = 0;
        result = 0;
        do {
            b = encoded.charCodeAt(index++) - 63;
            result |= (b & 0x1f) << shift;
            shift += 5;
        } while (b >= 0x20);
        const dlng = result & 1 ? ~(result >> 1) : result >> 1;
        lng += dlng;
        array.push({ lat: lat * precision, lon: lng * precision });
    }
    return array;
}
