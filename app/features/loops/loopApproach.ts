// The edge of town, read from the vector tiles of the offline map: where a loop asked from the middle of a town can start so it is on paths and
// tracks instead of in the streets. The choice of the points is `approachCandidates`; this is the map's side of it.
import { type TrailheadCandidate, APPROACH_RADIUS, approachAccepted, fromWebMercator, nearestTrailheads } from '~/features/loops/approachCandidates';
import type { LoopProfile } from '~/features/loops/loopRequest';
import { packageService } from '~/services/PackageService';
import type { MapPos } from '~/utils/geo';

/** The tiles are read at the zoom the paths and the buildings of the map are at. */
const TILE_ZOOM = 14;
/** What counts as built up land. */
const URBAN_CLASSES = new Set(['residential', 'commercial', 'industrial', 'retail', 'garages', 'railway']);
const TRAIL_CLASSES = new Set(['path', 'track']);
/** m: a building this close makes the place part of the town */
const BUILDING_REACH = 40;
/** m: a polygon within this much of the point holds it */
const POLYGON_REACH = 1;
const MAX_TRAIL_FEATURES = 5000;

const tileSearch = { minZoom: TILE_ZOOM, maxZoom: TILE_ZOOM, preventDuplicates: false };

/** In a built up landuse, or next to a building. A map without tiles has no town. */
export async function isTown(position: MapPos): Promise<boolean> {
    const buildings = await packageService.searchInVectorTiles({ ...tileSearch, position, searchRadius: BUILDING_REACH, layers: ['building'], maxResults: 1, sortByDistance: false });
    if (buildings?.length) {
        return true;
    }
    const landuse = await packageService.searchInVectorTiles({ ...tileSearch, position, searchRadius: POLYGON_REACH, layers: ['landuse'], maxResults: 50, sortByDistance: false });
    return !!landuse?.some((feature) => URBAN_CLASSES.has(feature.properties?.class));
}

function lineVertices(geometry: GeoJSON.Geometry): MapPos[] {
    const lines = geometry.type === 'LineString' ? [geometry.coordinates] : geometry.type === 'MultiLineString' ? geometry.coordinates : [];
    // the tile search answers in meters of the spherical mercator
    return lines.flatMap((line) => line.map(([x, y]) => fromWebMercator(x, y)));
}

/** The points of the paths and tracks around `origin`, nearest first. */
async function trailVertices(origin: MapPos): Promise<MapPos[]> {
    const features = await packageService.searchInVectorTiles({
        ...tileSearch,
        position: origin,
        searchRadius: APPROACH_RADIUS,
        layers: ['transportation'],
        maxResults: MAX_TRAIL_FEATURES,
        sortByDistance: true
    });
    return (features ?? []).filter((feature) => TRAIL_CLASSES.has(feature.properties?.class)).flatMap((feature) => lineVertices(feature.geometry));
}

export interface Approach {
    /** where the loop starts: the nearest paths outside the town */
    position: MapPos;
    /** km from the start to there, along the roads of the profile */
    km: number;
}

/**
 * When `start` is in town: the way out of it that takes the least to walk or ride, for a loop of `lengthKm` that begins there. Nothing when the
 * start is not in town, when no path is near, or when going out and back is too much of the loop.
 */
export async function findApproach({ costingOptions, lengthKm, profile, start }: { start: MapPos; profile: LoopProfile; costingOptions: object; lengthKm: number }): Promise<Approach | null> {
    if (!(await isTown(start))) {
        DEV_LOG && console.log('loop approach: not in town');
        return null;
    }
    const vertices = await trailVertices(start);
    const candidates = await nearestTrailheads({ origin: start, vertices, isTown });
    DEV_LOG && console.log('loop approach: in town,', vertices.length, 'path points,', candidates.length, 'ways out');
    let best: Approach | null = null;
    // one after the other: the routing service takes its profile from a setting
    for (const candidate of candidates) {
        const km = await routedKm(start, candidate, profile, costingOptions);
        if (km !== null && (!best || km < best.km)) {
            best = { position: candidate.position, km };
        }
    }
    DEV_LOG && console.log('loop approach: best way out', best && best.km.toFixed(2), 'km for a loop of', lengthKm);
    return best && approachAccepted(best.km, lengthKm) ? best : null;
}

async function routedKm(start: MapPos, candidate: TrailheadCandidate, profile: LoopProfile, costingOptions: object) {
    try {
        const route = await packageService.computeRoute({ points: [start, candidate.position], profile, costingOptions, preview: true });
        return route.totalDistance / 1000;
    } catch {
        // no way there on the roads of this profile: the next candidate
        return null;
    }
}
