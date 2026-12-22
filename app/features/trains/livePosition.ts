import type { TransitousLeg, TransitousPlace } from '~/features/trains/TransitousService';

// No open feed gives the GPS position of a train (Transitous and the SNCF feeds carry times and delays, never vehicle
// positions): the position is the one the times say, along the path of the train. It is an estimate.

export interface TimedStop {
    lat: number;
    lon: number;
    name?: string;
    arrivalMillis: number;
    departureMillis: number;
}

/** `beforeDeparture`, `atStop` (stopped at `stopIndex`), `moving` (past `stopIndex`), `arrived` */
export type TrainPhase = 'beforeDeparture' | 'atStop' | 'moving' | 'arrived';

export interface TrainPosition {
    lat: number;
    lon: number;
    /** degrees, 0 is north */
    bearing: number;
    phase: TrainPhase;
    /** the last stop reached */
    stopIndex: number;
    /** 0 to 1, of the time of the trip */
    progress: number;
}

const EARTH_RADIUS = 6371000;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

function distance(from: number[], to: number[]) {
    const deltaLat = toRadians(to[1] - from[1]);
    const deltaLon = toRadians(to[0] - from[0]);
    const haversine = Math.sin(deltaLat / 2) ** 2 + Math.cos(toRadians(from[1])) * Math.cos(toRadians(to[1])) * Math.sin(deltaLon / 2) ** 2;
    return 2 * EARTH_RADIUS * Math.asin(Math.sqrt(haversine));
}

function bearing(from: number[], to: number[]) {
    const deltaLon = toRadians(to[0] - from[0]);
    const y = Math.sin(deltaLon) * Math.cos(toRadians(to[1]));
    const x = Math.cos(toRadians(from[1])) * Math.sin(toRadians(to[1])) - Math.sin(toRadians(from[1])) * Math.cos(toRadians(to[1])) * Math.cos(deltaLon);
    return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** the vertex of the path each stop is nearest to, the stops being met in order */
function stopVertices(stops: TimedStop[], path: number[][]) {
    let from = 0;
    return stops.map((stop) => {
        let best = from;
        let bestDistance = Infinity;
        for (let index = from; index < path.length; index++) {
            const candidate = distance([stop.lon, stop.lat], path[index]);
            if (candidate < bestDistance) {
                bestDistance = candidate;
                best = index;
            }
        }
        from = best;
        return best;
    });
}

/** The part of a train's path that runs from one of its stops to another, both included: what a traveller rides when boarding mid-trip. */
export function pathBetweenStops(stops: TimedStop[], path: number[][], fromIndex: number, toIndex: number): number[][] {
    const vertices = stopVertices(stops, path);
    return path.slice(vertices[fromIndex], vertices[toIndex] + 1);
}

/** Where a train is at `now`, from the times of its stops and the path it runs on (`[lon, lat]` points). */
export function estimatePosition(stops: TimedStop[], path: number[][], now: number): TrainPosition | undefined {
    if (stops.length < 2 || path.length < 2) {
        return undefined;
    }
    const last = stops.length - 1;
    const start = stops[0].departureMillis;
    const end = stops[last].arrivalMillis;
    const progress = end > start ? Math.max(0, Math.min(1, (now - start) / (end - start))) : 1;
    const vertices = stopVertices(stops, path);
    const heading = (vertex: number) => bearing(path[Math.min(vertex, path.length - 2)], path[Math.min(vertex, path.length - 2) + 1]);
    const at = (stopIndex: number, phase: TrainPhase): TrainPosition => ({
        lat: stops[stopIndex].lat,
        lon: stops[stopIndex].lon,
        bearing: heading(vertices[stopIndex]),
        phase,
        stopIndex,
        progress
    });
    if (now < start) {
        return at(0, 'beforeDeparture');
    }
    if (now >= end) {
        return at(last, 'arrived');
    }
    for (let index = 0; index < last; index++) {
        if (now < stops[index].departureMillis) {
            return at(index, 'atStop');
        }
        const next = stops[index + 1];
        if (now >= next.arrivalMillis) {
            continue;
        }
        const from = vertices[index];
        const to = Math.max(vertices[index + 1], from);
        const fraction = (now - stops[index].departureMillis) / Math.max(1, next.arrivalMillis - stops[index].departureMillis);
        let total = 0;
        for (let vertex = from; vertex < to; vertex++) {
            total += distance(path[vertex], path[vertex + 1]);
        }
        let wanted = total * fraction;
        for (let vertex = from; vertex < to; vertex++) {
            const length = distance(path[vertex], path[vertex + 1]);
            if (wanted <= length || vertex === to - 1) {
                const ratio = length ? Math.min(1, wanted / length) : 0;
                return {
                    lat: path[vertex][1] + (path[vertex + 1][1] - path[vertex][1]) * ratio,
                    lon: path[vertex][0] + (path[vertex + 1][0] - path[vertex][0]) * ratio,
                    bearing: bearing(path[vertex], path[vertex + 1]),
                    phase: 'moving',
                    stopIndex: index,
                    progress
                };
            }
            wanted -= length;
        }
    }
    return at(last, 'arrived');
}

function timedStop(place: TransitousPlace, first: boolean, last: boolean): TimedStop {
    const arrival = Date.parse(place.arrival ?? place.scheduledArrival ?? place.departure ?? place.scheduledDeparture);
    const departure = Date.parse(place.departure ?? place.scheduledDeparture ?? place.arrival ?? place.scheduledArrival);
    return {
        lat: place.lat,
        lon: place.lon,
        name: place.name,
        arrivalMillis: first ? departure : arrival,
        departureMillis: last ? arrival : departure
    };
}

/** The stops of a train's leg, the ends and those between, with the times that include the delay. */
export function stopsOfLeg(leg: TransitousLeg): TimedStop[] {
    const places = [leg.from, ...(leg.intermediateStops ?? []), leg.to];
    return places.map((place, index) => timedStop(place, index === 0, index === places.length - 1));
}

/** The path cut where the train is: what it has done (it ends at the train) and what is left (it starts there). */
export function splitPathAt(path: number[][], point: { lat: number; lon: number }): { behind: number[][]; ahead: number[][] } {
    const here = [point.lon, point.lat];
    let best = 0;
    let bestDistance = Infinity;
    for (let index = 0; index < path.length - 1; index++) {
        const [startLon, startLat] = path[index];
        const [endLon, endLat] = path[index + 1];
        const deltaLon = endLon - startLon;
        const deltaLat = endLat - startLat;
        const length = deltaLon ** 2 + deltaLat ** 2;
        // planar, which is all a segment of a path needs
        const ratio = length ? Math.max(0, Math.min(1, ((point.lon - startLon) * deltaLon + (point.lat - startLat) * deltaLat) / length)) : 0;
        const candidate = (startLon + deltaLon * ratio - point.lon) ** 2 + (startLat + deltaLat * ratio - point.lat) ** 2;
        if (candidate < bestDistance) {
            bestDistance = candidate;
            best = index;
        }
    }
    const behind = path.slice(0, best + 1);
    const ahead = path.slice(best + 1);
    // a train on a vertex of the path adds none
    const onVertex = (vertex: number[]) => vertex[0] === here[0] && vertex[1] === here[1];
    return {
        behind: onVertex(behind[behind.length - 1]) ? behind : [...behind, here],
        ahead: ahead.length && onVertex(ahead[0]) ? ahead : [here, ...ahead]
    };
}
