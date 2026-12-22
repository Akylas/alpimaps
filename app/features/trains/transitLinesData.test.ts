import { describe, expect, it } from 'vitest';

import type { TransitousRouteShapes } from '~/features/trains/transitLinesData';
import { dedupeFeatures, featuresOfModes, transitLineFeatures } from '~/features/trains/transitLinesData';

// the test's own encoder: a path of [lat, lon] points as the 6 digits polyline Transitous answers
function encode(points: [number, number][]) {
    let previousLat = 0;
    let previousLon = 0;
    let encoded = '';
    const encodeNumber = (value: number) => {
        let rest = value < 0 ? ~(value << 1) : value << 1;
        let text = '';
        while (rest >= 0x20) {
            text += String.fromCharCode((0x20 | (rest & 0x1f)) + 63);
            rest >>= 5;
        }
        return text + String.fromCharCode(rest + 63);
    };
    for (const [lat, lon] of points) {
        const latUnits = Math.round(lat * 1e6);
        const lonUnits = Math.round(lon * 1e6);
        encoded += encodeNumber(latUnits - previousLat) + encodeNumber(lonUnits - previousLon);
        previousLat = latUnits;
        previousLon = lonUnits;
    }
    return encoded;
}

interface Piece {
    from: string;
    to: string;
    points: [number, number][];
}
interface TestRoute {
    mode: string;
    name: string;
    color?: string;
    id?: string;
    pieces: Piece[];
}

// the answer of `experimental/map/routes` for some routes: the stops and paths are listed once, the routes point at them
function answerOf(routes: TestRoute[]): TransitousRouteShapes {
    const stops: TransitousRouteShapes['stops'] = [];
    const polylines: TransitousRouteShapes['polylines'] = [];
    const stopIndex = (stopId: string, [lat, lon]: [number, number]) => {
        let index = stops.findIndex((stop) => stop.stopId === stopId);
        if (index < 0) {
            index = stops.push({ stopId, lat, lon }) - 1;
        }
        return index;
    };
    return {
        stops,
        polylines,
        routes: routes.map((route) => ({
            mode: route.mode,
            transitRoutes: [{ id: route.id ?? `id-${route.name}`, shortName: route.name, color: route.color }],
            segments: route.pieces.map((piece) => ({
                from: stopIndex(piece.from, piece.points[0]),
                to: stopIndex(piece.to, piece.points[piece.points.length - 1]),
                polyline: polylines.push({ polyline: { points: encode(piece.points), precision: 6 } }) - 1
            }))
        }))
    };
}

const PARIS = { min: { lat: 48, lon: 2 }, max: { lat: 49, lon: 3 } };
const piece = (from: string, to: string, points: [number, number][]): Piece => ({ from, to, points });
const AB = piece('A', 'B', [
    [48.85, 2.33],
    [48.86, 2.34]
]);
const BC = piece('B', 'C', [
    [48.86, 2.34],
    [48.87, 2.36]
]);
const BD = piece('B', 'D', [
    [48.86, 2.34],
    [48.85, 2.36]
]);
// a road's path: a point every few hundred metres at most
const ROAD = piece('A', 'B', [
    [48.85, 2.33],
    [48.8533, 2.3333],
    [48.8566, 2.3366],
    [48.86, 2.34]
]);
const metro = (pieces: Piece[], extra: Partial<TestRoute> = {}): TestRoute => ({ mode: 'SUBWAY', name: '4', color: 'a0006e', pieces, ...extra });

describe('transitLineFeatures', () => {
    it('draws a line once however many routes of it run the same piece', () => {
        const features = transitLineFeatures(answerOf([metro([AB]), metro([AB])]), 'cell', PARIS);
        expect(features).toHaveLength(1);
        expect(features[0].geometry.type).toBe('LineString');
    });

    it('joins the pieces of a line between its stops into one path, the junction once', () => {
        const [feature] = transitLineFeatures(answerOf([metro([AB, BC])]), 'cell', PARIS);
        expect(feature.geometry.coordinates).toEqual([
            [2.33, 48.85],
            [2.34, 48.86],
            [2.36, 48.87]
        ]);
    });

    it('does not join two pieces that do not meet, which would draw a straight line from one to the other', () => {
        const apart = piece('B', 'C', [
            [48.865, 2.345],
            [48.875, 2.36]
        ]);
        const features = transitLineFeatures(answerOf([metro([AB, apart])]), 'cell', PARIS);
        expect(features).toHaveLength(2);
    });

    it('stops a path where the line forks', () => {
        const features = transitLineFeatures(answerOf([metro([AB, BC, BD])]), 'cell', PARIS);
        expect(features).toHaveLength(3);
        expect(new Set(features.map((feature) => feature.id)).size).toBe(3);
    });

    it('joins in whatever order the pieces come', () => {
        const features = transitLineFeatures(answerOf([metro([BC, AB])]), 'cell', PARIS);
        expect(features).toHaveLength(1);
        expect(features[0].geometry.coordinates).toHaveLength(3);
    });

    it('gives a line of an area its own id and what the line page and the style read', () => {
        const [feature] = transitLineFeatures(answerOf([metro([AB], { id: '117' })]), '117:3256', PARIS);
        expect(feature.id).toBe('117:3256|SUBWAY|4|a0006e|0');
        expect(feature.properties).toMatchObject({ route_id: 'SUBWAY|4|a0006e', line_id: '117', route_short_name: '4', route_color: '#a0006e', route_text_color: '#ffffff', route_type: 1 });
    });

    it('keeps the metros, trams and buses apart, and leaves the trains to the map', () => {
        const features = transitLineFeatures(
            answerOf([
                metro([AB]),
                { mode: 'TRAM', name: 'T3', pieces: [AB] },
                { mode: 'BUS', name: '58', color: '00643c', pieces: [ROAD] },
                { mode: 'HIGHSPEED_RAIL', name: 'K', color: 'ff0000', pieces: [AB] }
            ]),
            'cell',
            PARIS
        );
        expect(features.map((feature) => feature.properties.route_short_name).sort()).toEqual(['4', '58', 'T3']);
    });

    it('gives each line a colour and the text colour that reads on it, the style having no guess that draws', () => {
        const [dark, bright, none] = transitLineFeatures(answerOf([metro([AB]), metro([AB], { name: '1', color: 'ffbe00' }), { mode: 'TRAM', name: 'T3', pieces: [AB] }]), 'cell', PARIS);
        expect(dark.properties).toMatchObject({ route_color: '#a0006e', route_text_color: '#ffffff' });
        expect(bright.properties).toMatchObject({ route_color: '#ffbe00', route_text_color: '#000000' });
        expect(none.properties).toMatchObject({ route_color: '#6b7280', route_text_color: '#ffffff' });
    });

    it('tells two lines of the same name and colour apart by their mode', () => {
        const features = transitLineFeatures(answerOf([metro([AB], { name: '1' }), { mode: 'BUS', name: '1', color: 'a0006e', pieces: [ROAD] }]), 'cell', PARIS);
        expect(new Set(features.map((feature) => feature.properties.route_id)).size).toBe(2);
    });

    it('leaves out a route that has no name to read', () => {
        expect(transitLineFeatures(answerOf([metro([AB], { name: '' })]), 'cell', PARIS)).toEqual([]);
    });

    it('leaves out the pieces that are not in the area asked, Transitous answers more than that', () => {
        const lyon = { min: { lat: 45.7, lon: 4.8 }, max: { lat: 45.8, lon: 4.9 } };
        expect(transitLineFeatures(answerOf([metro([AB])]), 'cell', lyon)).toEqual([]);
    });

    it('drops a point of a path that is nowhere near its stops, Transitous has some at the other end of the world', () => {
        const stray = piece('A', 'B', [AB.points[0], [0.0004, -4.35603], AB.points[1]]);
        const [feature] = transitLineFeatures(answerOf([metro([stray])]), 'cell', PARIS);
        expect(feature.geometry.coordinates).toEqual(AB.points.map(([lat, lon]) => [lon, lat]));
    });

    it('keeps a winding path whole, a road up a mountain leaves the box of its two stops', () => {
        const winding = piece('A', 'B', [AB.points[0], [48.865, 2.33], [48.88, 2.33], [48.895, 2.335], [48.88, 2.34], [48.865, 2.345], AB.points[1]]);
        const [feature] = transitLineFeatures(answerOf([metro([winding])]), 'cell', PARIS);
        expect(feature.geometry.coordinates).toHaveLength(7);
    });

    it('cuts a path where it jumps, the straight line across a gap in the data is not a road', () => {
        const gap = piece('A', 'B', [
            [48.85, 2.33],
            [48.851, 2.331],
            [48.852, 2.332],
            [48.88, 2.36],
            [48.881, 2.361],
            [48.882, 2.362]
        ]);
        const features = transitLineFeatures(answerOf([metro([gap])]), 'cell', PARIS);
        expect(features.map((feature) => feature.geometry.coordinates.length)).toEqual([3, 3]);
    });

    it('cuts a path at a jump of a kilometre too, the straight lines a bus feed draws over a mountain', () => {
        const jump = piece('A', 'B', [
            [48.85, 2.33],
            [48.851, 2.331],
            [48.852, 2.332],
            [48.8605, 2.332],
            [48.8615, 2.333],
            [48.8625, 2.334]
        ]);
        const features = transitLineFeatures(answerOf([{ mode: 'BUS', name: '7', color: '33a457', pieces: [jump] }]), 'cell', PARIS);
        expect(features.map((feature) => feature.geometry.coordinates.length)).toEqual([3, 3]);
    });

    it('does not cut a ferry, its crossing is a straight line', () => {
        const crossing = piece('A', 'B', [
            [48.85, 2.33],
            [48.8605, 2.332]
        ]);
        const features = transitLineFeatures(answerOf([{ mode: 'FERRY', name: 'F1', color: '0092dd', pieces: [crossing] }]), 'cell', PARIS);
        expect(features).toHaveLength(1);
    });

    it('leaves out the pieces between stops far apart, the express lines that bury the city ones', () => {
        const express = piece('A', 'B', [
            [48.2, 2.3],
            [48.4, 2.3]
        ]);
        expect(transitLineFeatures(answerOf([{ mode: 'BUS', name: 'K21', color: '33a457', pieces: [express] }]), 'cell', PARIS)).toEqual([]);
    });
});

describe('transitLineFeatures of the trains of a city', () => {
    it('draws the regional trains that have a name, the RER and the S-Bahn, with stops further apart than a bus has', () => {
        // twelve kilometres, a point every kilometre and a half
        const rer = piece(
            'A',
            'B',
            Array.from({ length: 9 }, (_, index): [number, number] => [48.85 + index * 0.00625, 2.33 + index * 0.01875])
        );
        const features = transitLineFeatures(answerOf([{ mode: 'REGIONAL_RAIL', name: 'A', color: 'e2231a', pieces: [rer] }]), 'cell', PARIS);
        expect(features).toHaveLength(1);
        expect(features[0].properties).toMatchObject({ route_short_name: 'A', route_type: 100 });
    });
});

describe('featuresOfModes', () => {
    const features = transitLineFeatures(
        answerOf([
            metro([AB]),
            { mode: 'TRAM', name: 'T3', pieces: [AB] },
            { mode: 'BUS', name: '58', color: '00643c', pieces: [ROAD] },
            { mode: 'FERRY', name: 'F1', pieces: [AB] },
            { mode: 'REGIONAL_RAIL', name: 'A', color: 'e2231a', pieces: [AB] }
        ]),
        'cell',
        PARIS
    );
    const namesOf = (shown: Parameters<typeof featuresOfModes>[1]) =>
        featuresOfModes(features, shown)
            .map((feature) => feature.properties.route_short_name)
            .sort();

    it('keeps them all when all are shown', () => {
        expect(namesOf(['tram', 'bus', 'subway', 'rail'])).toEqual(['4', '58', 'A', 'F1', 'T3']);
    });

    it('leaves out the modes that are not shown, and shows several together', () => {
        expect(namesOf(['subway', 'rail'])).toEqual(['4', 'A', 'F1']);
        expect(namesOf(['tram'])).toEqual(['F1', 'T3']);
        expect(namesOf([])).toEqual(['F1']);
    });
});

describe('dedupeFeatures', () => {
    const west = { min: { lat: 48, lon: 2 }, max: { lat: 49, lon: 2.335 } };
    const east = { min: { lat: 48, lon: 2.335 }, max: { lat: 49, lon: 3 } };

    it('keeps a line that crosses two cells once: both cells draw it', () => {
        const answer = answerOf([metro([AB]), { mode: 'TRAM', name: 'T3', pieces: [BC] }]);
        const both = [...transitLineFeatures(answer, 'west', west), ...transitLineFeatures(answer, 'east', east)];
        // AB is in both cells, BC only in the east one
        expect(both).toHaveLength(3);
        expect(
            dedupeFeatures(both)
                .map((feature) => feature.properties.route_short_name)
                .sort()
        ).toEqual(['4', 'T3']);
    });

    it('keeps the first of them, and the order of the others', () => {
        const answer = answerOf([metro([AB])]);
        const both = [...transitLineFeatures(answer, 'west', west), ...transitLineFeatures(answer, 'east', east)];
        expect(dedupeFeatures(both)[0].id).toMatch(/^west\|/);
    });

    it('keeps the lines of the same name that go elsewhere, and the same path of another line', () => {
        const features = [
            ...transitLineFeatures(answerOf([metro([AB])]), 'cell', PARIS),
            ...transitLineFeatures(answerOf([metro([BC])]), 'cell', PARIS),
            ...transitLineFeatures(answerOf([{ mode: 'TRAM', name: '4', color: 'a0006e', pieces: [AB] }]), 'cell', PARIS)
        ];
        expect(dedupeFeatures(features)).toHaveLength(3);
    });
});
