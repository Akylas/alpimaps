// Where the town ends: from the points of the paths and tracks around a start in town, the ones outside the town, nearest first. Pure: the map
// is asked through `isTown`, nothing here may import NativeScript.
import type { MapPos } from '~/utils/geo';

/** m: how far from the start the way out is looked for */
export const APPROACH_RADIUS = 4000;
export const APPROACH_MAX_CANDIDATES = 6;
/** m: two ways out closer than this are the same one */
export const APPROACH_SEPARATION = 250;
/** The way out and back may take this share of the loop: past it the loop starts where the person is. */
export const APPROACH_SHARE = 0.4;

const METERS_PER_DEGREE = 111195;

function metersBetween(first: MapPos, second: MapPos) {
    const dy = (second.lat - first.lat) * METERS_PER_DEGREE;
    const dx = (second.lon - first.lon) * METERS_PER_DEGREE * Math.cos((first.lat * Math.PI) / 180);
    return Math.hypot(dx, dy);
}

export interface TrailheadCandidate {
    position: MapPos;
    /** m as the crow flies from the start */
    meters: number;
}

export async function nearestTrailheads({
    isTown,
    max = APPROACH_MAX_CANDIDATES,
    origin,
    radius = APPROACH_RADIUS,
    separation = APPROACH_SEPARATION,
    vertices
}: {
    origin: MapPos;
    /** the points of the paths and tracks around the start */
    vertices: MapPos[];
    isTown: (position: MapPos) => Promise<boolean>;
    max?: number;
    radius?: number;
    separation?: number;
}): Promise<TrailheadCandidate[]> {
    const near = vertices.map((position) => ({ position, meters: metersBetween(origin, position) })).filter((candidate) => candidate.meters <= radius);
    near.sort((first, second) => first.meters - second.meters);
    const candidates: TrailheadCandidate[] = [];
    const asked: MapPos[] = [];
    for (const point of near) {
        if (candidates.length >= max) {
            break;
        }
        // the points of one path follow each other: asking about each of them is asking about the same place
        if (asked.some((other) => metersBetween(other, point.position) < separation / 4)) {
            continue;
        }
        asked.push(point.position);
        if (await isTown(point.position)) {
            continue;
        }
        if (candidates.some((other) => metersBetween(other.position, point.position) < separation)) {
            continue;
        }
        candidates.push(point);
    }
    return candidates;
}

/** `km`: the way from the start to the way out, taken twice. */
export function approachAccepted(km: number, loopKm: number, share = APPROACH_SHARE) {
    return 2 * km <= share * loopKm;
}

const EARTH_RADIUS = 6378137;

/** The geometries the tile search answers with are in meters of the spherical mercator, not in degrees. */
export function fromWebMercator(x: number, y: number): MapPos {
    return { lat: ((2 * Math.atan(Math.exp(y / EARTH_RADIUS)) - Math.PI / 2) * 180) / Math.PI, lon: ((x / EARTH_RADIUS) * 180) / Math.PI };
}
