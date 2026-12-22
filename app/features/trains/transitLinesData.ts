// What a worker does with Transitous' answer, so it imports nothing that needs the app: a plain module
import type { Feature, LineString } from 'geojson';
import { decompress } from '~/utils/polyline';

const COORDINATE_ROUNDING = 1e5;
export const DEFAULT_COLOR = '#6b7280';

// the trains are on the map already, and the style does not draw GTFS type 2: the regional trains with a name (RER, S-Bahn) have a type of their own
export const ROUTE_TYPES: Record<string, number> = { TRAM: 0, SUBWAY: 1, BUS: 3, FERRY: 4, REGIONAL_RAIL: 100, SUBURBAN: 100 };

export type TransitMode = 'tram' | 'bus' | 'subway' | 'rail';
export const TRANSIT_MODES: TransitMode[] = ['tram', 'bus', 'subway', 'rail'];

const MODE_ROUTE_TYPE: Record<TransitMode, number> = { tram: ROUTE_TYPES.TRAM, bus: ROUTE_TYPES.BUS, subway: ROUTE_TYPES.SUBWAY, rail: ROUTE_TYPES.REGIONAL_RAIL };

/** The lines of the modes shown: a ferry is always. */
export function featuresOfModes<T extends Feature>(features: T[], shown: TransitMode[]) {
    const hiddenTypes = TRANSIT_MODES.filter((mode) => !shown.includes(mode)).map((mode) => MODE_ROUTE_TYPE[mode]);
    return features.filter((feature) => !hiddenTypes.includes(feature.properties.route_type));
}

/** Black on a light colour, white on a dark one: the brightness the line chips use. */
function textColorOn(color: string) {
    const [red, green, blue] = [1, 3, 5].map((index) => parseInt(color.slice(index, index + 2), 16));
    return (red * 299 + green * 587 + blue * 114) / 1000 >= 170 ? '#000000' : '#ffffff';
}

/** The area a cell asks for. */
export interface LineArea {
    min: { lat: number; lon: number };
    max: { lat: number; lon: number };
}

// how far a point of a path may be from the box of its two stops, besides its size: a path bends, it does not leave
const PATH_MARGIN_DEGREES = 0.05;

/** Transitous has paths with a point at the other end of the world: the points that are not near the stops are left out. */
function pathNearStops(coordinates: number[][], from: LineArea['min'], to: LineArea['min']) {
    const width = Math.abs(from.lon - to.lon);
    const height = Math.abs(from.lat - to.lat);
    const lonMargin = PATH_MARGIN_DEGREES + width;
    const latMargin = PATH_MARGIN_DEGREES + height;
    return coordinates.filter(
        ([lon, lat]) =>
            lon >= Math.min(from.lon, to.lon) - lonMargin &&
            lon <= Math.max(from.lon, to.lon) + lonMargin &&
            lat >= Math.min(from.lat, to.lat) - latMargin &&
            lat <= Math.max(from.lat, to.lat) + latMargin
    );
}

// Express lines have stops tens of kilometres apart, in many variants: drawn over a city they bury its lines. The
// regional trains are the exception: the stops of an RER are that far apart.
const MAX_STOPS_DISTANCE_METERS = 5000;
const MAX_RAIL_STOPS_DISTANCE_METERS = 25000;
const METERS_PER_DEGREE = 111_000;

function stopsAreFarApart(from: LineArea['min'], to: LineArea['min'], routeType: number) {
    const lonMeters = (from.lon - to.lon) * METERS_PER_DEGREE * Math.cos(((from.lat + to.lat) / 2) * (Math.PI / 180));
    return Math.hypot((from.lat - to.lat) * METERS_PER_DEGREE, lonMeters) > (routeType === ROUTE_TYPES.REGIONAL_RAIL ? MAX_RAIL_STOPS_DISTANCE_METERS : MAX_STOPS_DISTANCE_METERS);
}

// Some paths jump over a part their feed has no shape for: drawn, it is a straight line across the hill. A road's shape
// has a point every few tens of metres. A metro or a tram runs straight for a kilometre or more, a ferry crossing is one.
const MAX_STEP_METERS: Record<number, number> = { [ROUTE_TYPES.BUS]: 500, [ROUTE_TYPES.TRAM]: 2000, [ROUTE_TYPES.SUBWAY]: 2000, [ROUTE_TYPES.REGIONAL_RAIL]: 2000, [ROUTE_TYPES.FERRY]: Infinity };

function splitAtGaps(coordinates: number[][], maxStepMeters: number) {
    const runs: number[][][] = [[coordinates[0]]];
    for (let index = 1; index < coordinates.length; index++) {
        const [lon, lat] = coordinates[index];
        const [previousLon, previousLat] = coordinates[index - 1];
        const lonMeters = (lon - previousLon) * METERS_PER_DEGREE * Math.cos((lat * Math.PI) / 180);
        if (Math.hypot((lat - previousLat) * METERS_PER_DEGREE, lonMeters) > maxStepMeters) {
            runs.push([]);
        }
        runs[runs.length - 1].push(coordinates[index]);
    }
    return runs.filter((run) => run.length > 1);
}

function inArea(coordinates: number[][], area: LineArea) {
    return coordinates.some(([lon, lat]) => lon >= area.min.lon && lon <= area.max.lon && lat >= area.min.lat && lat <= area.max.lat);
}

interface Edge {
    from: string;
    to: string;
    coordinates: number[][];
}

// how far the start of a piece may be from the end of the one before: more is not a junction, joining would draw a line across
const JOIN_TOLERANCE_DEGREES = 0.001;

/** The paths of some pieces between stops: a path goes on through a stop only where the line neither forks nor merges. */
function chainEdges(edges: Edge[]) {
    const outgoing = new Map<string, Edge[]>();
    const incomingCount = new Map<string, number>();
    for (const edge of edges) {
        outgoing.set(edge.from, [...(outgoing.get(edge.from) ?? []), edge]);
        incomingCount.set(edge.to, (incomingCount.get(edge.to) ?? 0) + 1);
    }
    const goesThrough = (stop: string) => incomingCount.get(stop) === 1 && outgoing.get(stop)?.length === 1;
    const used = new Set<Edge>();
    const paths: number[][][] = [];
    const walk = (first: Edge) => {
        const coordinates = [...first.coordinates];
        used.add(first);
        let current = first;
        while (goesThrough(current.to)) {
            const next = outgoing.get(current.to)[0];
            const [endLon, endLat] = coordinates[coordinates.length - 1];
            const [startLon, startLat] = next.coordinates[0];
            if (used.has(next) || Math.abs(endLon - startLon) > JOIN_TOLERANCE_DEGREES || Math.abs(endLat - startLat) > JOIN_TOLERANCE_DEGREES) {
                break;
            }
            used.add(next);
            // it starts where the last one ended
            coordinates.push(...next.coordinates.slice(1));
            current = next;
        }
        paths.push(coordinates);
    };
    for (const edge of edges) {
        if (!used.has(edge) && !goesThrough(edge.from)) {
            walk(edge);
        }
    }
    // what is left is a loop, which has no start
    for (const edge of edges) {
        if (!used.has(edge)) {
            walk(edge);
        }
    }
    return paths;
}

/** What `experimental/map/routes` answers: the routes of an area, pointing at the stops and the paths, listed once. */
export interface TransitousRouteShapes {
    routes: {
        mode: string;
        transitRoutes: { id: string; shortName?: string; longName?: string; color?: string; textColor?: string }[];
        segments: { from: number; to: number; polyline: number }[];
    }[];
    polylines: { polyline: { points: string; precision: number } }[];
    stops: { stopId: string; lat: number; lon: number }[];
}

/**
 * The lines of an area, one feature for each path of a line. A line is the routes of the same mode, name and colour,
 * cut in a piece per pair of stops: the pieces are kept once and joined, which is a lot less to draw and to label.
 */
export function transitLineFeatures(answer: TransitousRouteShapes, areaKey: string, area: LineArea): Feature<LineString>[] {
    const lines = new Map<string, { id: string; properties: Feature['properties']; edges: Map<string, Edge> }>();
    const paths = new Map<number, number[][]>();
    for (const route of answer.routes) {
        const routeType = ROUTE_TYPES[route.mode];
        if (routeType === undefined) {
            continue;
        }
        for (const segment of route.segments) {
            const from = answer.stops[segment.from];
            const to = answer.stops[segment.to];
            if (!from || !to || stopsAreFarApart(from, to, routeType)) {
                continue;
            }
            let coordinates = paths.get(segment.polyline);
            if (!coordinates) {
                const { points, precision } = answer.polylines[segment.polyline].polyline;
                // rounded to the digits kept: 2.3600000000000003 is longer to write and read
                coordinates = pathNearStops(
                    decompress(points, precision).map(({ lat, lon }) => [Math.round(lon * COORDINATE_ROUNDING) / COORDINATE_ROUNDING, Math.round(lat * COORDINATE_ROUNDING) / COORDINATE_ROUNDING]),
                    from,
                    to
                );
                paths.set(segment.polyline, coordinates);
            }
            // Transitous answers the routes that cross the area whole: only the pieces of the area are drawn
            if (coordinates.length < 2 || !inArea(coordinates, area)) {
                continue;
            }
            for (const transitRoute of route.transitRoutes) {
                const name = transitRoute.shortName;
                if (!name) {
                    continue;
                }
                const routeId = `${route.mode}|${name}|${transitRoute.color ?? ''}`;
                let line = lines.get(routeId);
                if (!line) {
                    const color = transitRoute.color ? `#${transitRoute.color}` : DEFAULT_COLOR;
                    line = {
                        edges: new Map(),
                        id: `${areaKey}|${routeId}`,
                        properties: { route_id: routeId, line_id: transitRoute.id, route_short_name: name, route_color: color, route_text_color: textColorOn(color), route_type: routeType }
                    };
                    lines.set(routeId, line);
                }
                const edgeKey = `${from.stopId}>${to.stopId}`;
                if (!line.edges.has(edgeKey)) {
                    line.edges.set(edgeKey, { from: from.stopId, to: to.stopId, coordinates });
                }
            }
        }
    }
    // a LineString each: the style places the badge along a line, which a MultiLineString may not give it
    return [...lines.values()].flatMap(({ edges, id, properties }) =>
        chainEdges([...edges.values()])
            .flatMap((path) => splitAtGaps(path, MAX_STEP_METERS[properties.route_type]))
            .map((coordinates, index): Feature<LineString> => ({ type: 'Feature', id: `${id}|${index}`, geometry: { type: 'LineString', coordinates }, properties }))
    );
}

/** A line that crosses two cells is in the answer of both: the same path of the same line is kept once, the first one. */
export function dedupeFeatures<T extends Feature<LineString>>(features: T[]) {
    const seen = new Set<string>();
    return features.filter((feature) => {
        const { coordinates } = feature.geometry;
        const last = coordinates[coordinates.length - 1];
        const key = `${feature.properties.route_id}|${coordinates.length}|${coordinates[0]}|${last}`;
        if (seen.has(key)) {
            return false;
        }
        seen.add(key);
        return true;
    });
}
