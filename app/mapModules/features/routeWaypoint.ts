import { formatDistance } from '~/helpers/formatter';
import { lc } from '~/helpers/locale';
import { getMapContext } from '~/mapModules/MapModule';
import { registerMapFeature } from '~/mapModules/mapFeatures';
import { EARTH_RADIUS, type MapPos, TO_RAD, computeDistanceBetween, projectOnSegment } from '~/utils/geo';

const METERS_PER_DEGREE = TO_RAD * EARTH_RADIUS;
const DEFAULT_AMBIGUITY = 30;
const DEFAULT_LOOP_TOLERANCE = 50;
/** m. Two passes this close are the same place: the earliest one wins */
const SAME_PLACE = 1;

export interface InsertionOptions {
    /** polyline vertex of each waypoint, nondecreasing. Derived with `waypointPolylineIndices` when absent */
    waypointIndices?: number[];
    /** m. Segments this close to the best one are rivals: the passes of a loop or an out and back */
    ambiguity?: number;
    /** m. A route whose first and last waypoint are closer than this is a loop */
    loopTolerance?: number;
}

export interface InsertionResult {
    /** splice index: the new waypoint ends up at `waypoints[index]` */
    index: number;
    kind: 'prepend' | 'insert' | 'append';
    /** pre-insertion index of the neighbours, null when there is none on that side */
    prev: number | null;
    next: number | null;
    /** polyline segment the point projects on, null without a usable route */
    polylineIndex: number | null;
    /** m to the polyline, Infinity without a usable route */
    distanceFromRoute: number;
    /** m added by the new waypoint, as the straight-line sum d(prev,p)+d(p,next)-d(prev,next) */
    detour: number;
    basis: 'route' | 'straight';
}

function detourAt(point: MapPos, waypoints: MapPos[], index: number) {
    if (waypoints.length === 0) {
        return 0;
    }
    if (index === 0) {
        return computeDistanceBetween(point, waypoints[0]);
    }
    const prev = waypoints[index - 1];
    if (index === waypoints.length) {
        return computeDistanceBetween(prev, point);
    }
    const next = waypoints[index];
    return computeDistanceBetween(prev, point) + computeDistanceBetween(point, next) - computeDistanceBetween(prev, next);
}

function insertionAt(point: MapPos, waypoints: MapPos[], index: number, polylineIndex: number | null = null, distanceFromRoute = Number.POSITIVE_INFINITY): InsertionResult {
    return {
        index,
        kind: index === waypoints.length ? 'append' : index === 0 ? 'prepend' : 'insert',
        prev: index > 0 ? index - 1 : null,
        next: index < waypoints.length ? index : null,
        polylineIndex,
        distanceFromRoute,
        detour: detourAt(point, waypoints, index),
        basis: polylineIndex === null ? 'straight' : 'route'
    };
}

/**
 * Where a new waypoint goes: on the leg of the computed `route` the point lies on, so it is visited "on the way".
 * Without a route (not computed yet), the cheapest straight-line insertion, ties going to the end.
 */
export function computeInsertionIndex(point: MapPos, waypoints: MapPos[], route?: MapPos[], options: InsertionOptions = {}): InsertionResult {
    const { ambiguity = DEFAULT_AMBIGUITY, loopTolerance = DEFAULT_LOOP_TOLERANCE } = options;
    const count = waypoints.length;
    if (count < 2) {
        return insertionAt(point, waypoints, count);
    }
    if (!route || route.length < 2) {
        let bestIndex = count;
        let bestDetour = Number.POSITIVE_INFINITY;
        for (let index = 0; index <= count; index++) {
            const detour = detourAt(point, waypoints, index);
            if (detour <= bestDetour) {
                bestDetour = detour;
                bestIndex = index;
            }
        }
        return insertionAt(point, waypoints, bestIndex);
    }

    const segmentCount = route.length - 1;
    const projections = Array.from({ length: segmentCount }, (unused, segment) =>
        projectOnSegment(point.lat, point.lon, route[segment].lat, route[segment].lon, route[segment + 1].lat, route[segment + 1].lon)
    );
    let closest = 0;
    for (let segment = 1; segment < segmentCount; segment++) {
        if (projections[segment].distance < projections[closest].distance) {
            closest = segment;
        }
    }
    const isLoop = computeDistanceBetween(waypoints[0], waypoints[count - 1]) < loopTolerance;
    if (!isLoop) {
        if (closest === 0 && projections[0].ratio === 0) {
            return insertionAt(point, waypoints, 0, 0, projections[0].distance);
        }
        if (closest === segmentCount - 1 && projections[closest].ratio === 1) {
            return insertionAt(point, waypoints, count, closest, projections[closest].distance);
        }
    }

    const indices = options.waypointIndices ?? waypointPolylineIndices(waypoints, route);
    const limit = projections[closest].distance + ambiguity;
    // on a plateau (a point on a vertex) the later segment wins: it starts at that vertex, so the point goes after it
    let best: InsertionResult;
    for (let segment = 0; segment < segmentCount; segment++) {
        const { distance } = projections[segment];
        const isRival =
            distance <= limit && distance <= (projections[segment - 1]?.distance ?? Number.POSITIVE_INFINITY) && distance < (projections[segment + 1]?.distance ?? Number.POSITIVE_INFINITY);
        if (isRival) {
            const candidate = insertionAt(point, waypoints, insertionIndexAt(indices, segment), segment, distance);
            if (!best || candidate.detour < best.detour) {
                best = candidate;
            }
        }
    }
    return best;
}

/**
 * Polyline vertex of each waypoint, nondecreasing: the ends are pinned, a middle one takes the nearest vertex
 * at or after the previous waypoint's, so a place visited twice maps to its two passes.
 */
export function waypointPolylineIndices(waypoints: MapPos[], route: MapPos[]) {
    const lastVertex = route.length - 1;
    const indices = waypoints.map((unused, index) => (index === 0 ? 0 : lastVertex));
    for (let index = 1; index < waypoints.length - 1; index++) {
        const { lat, lon } = waypoints[index];
        let bestVertex = indices[index - 1];
        let bestDistance = Number.POSITIVE_INFINITY;
        for (let segment = indices[index - 1]; segment < lastVertex; segment++) {
            const projection = projectOnSegment(lat, lon, route[segment].lat, route[segment].lon, route[segment + 1].lat, route[segment + 1].lon);
            if (projection.distance < bestDistance - SAME_PLACE) {
                bestDistance = projection.distance;
                bestVertex = projection.ratio < 0.5 ? segment : segment + 1;
            }
        }
        indices[index] = bestVertex;
    }
    return indices;
}

/**
 * Splice index of a point lying on polyline segment `polylineIndex`, given the polyline vertex of each waypoint.
 * Always inside the route (1..length-1): a point on the line is between two waypoints.
 */
export function insertionIndexAt(waypointIndices: number[], polylineIndex: number) {
    let low = 0;
    let high = waypointIndices.length;
    // first waypoint starting after the segment
    while (low < high) {
        const middle = (low + high) >> 1;
        if (waypointIndices[middle] <= polylineIndex) {
            low = middle + 1;
        } else {
            high = middle;
        }
    }
    return Math.min(Math.max(low, 1), waypointIndices.length - 1);
}

/** The point of the polyline nearest to `point`, within `toleranceMeters`. */
export function hitTestRoute(route: MapPos[], point: MapPos, toleranceMeters: number) {
    const latMargin = toleranceMeters / METERS_PER_DEGREE;
    const lonMargin = latMargin / Math.cos(point.lat * TO_RAD);
    let hit: { segment: number; ratio: number; position: MapPos; distance: number } = null;
    for (let segment = 0; segment < route.length - 1; segment++) {
        const from = route[segment];
        const to = route[segment + 1];
        if (
            point.lat < Math.min(from.lat, to.lat) - latMargin ||
            point.lat > Math.max(from.lat, to.lat) + latMargin ||
            point.lon < Math.min(from.lon, to.lon) - lonMargin ||
            point.lon > Math.max(from.lon, to.lon) + lonMargin
        ) {
            continue;
        }
        const { distance, ratio } = projectOnSegment(point.lat, point.lon, from.lat, from.lon, to.lat, to.lon);
        if (distance <= toleranceMeters && (!hit || distance < hit.distance)) {
            hit = { segment, ratio, position: { lat: from.lat + (to.lat - from.lat) * ratio, lon: from.lon + (to.lon - from.lon) * ratio }, distance };
        }
    }
    return hit;
}

function insertionHint({ detour, kind, prev }: InsertionResult) {
    const extra = formatDistance(detour);
    switch (kind) {
        case 'prepend':
            return lc('add_waypoint_before_start', extra);
        case 'append':
            return lc('add_waypoint_after_end', extra);
        default:
            return lc('add_waypoint_between', prev + 1, prev + 2, extra);
    }
}

// a selected point can join the computed, unsaved route of the directions panel
registerMapFeature({
    id: 'routeWaypoint',
    itemActions: (item) => {
        const directionsPanel = getMapContext().mapModules.directionsPanel;
        if (directionsPanel?.isRouteWayPoint(item)) {
            return [{ id: 'remove_waypoint', text: 'mdi-map-marker-remove', tooltip: lc('remove_waypoint'), onTap: () => directionsPanel.removeRouteWayPoint(item) }];
        }
        const insertion = directionsPanel?.previewWayPointInsertion(item);
        return insertion ? [{ id: 'add_waypoint', text: 'mdi-map-marker-plus', tooltip: insertionHint(insertion), order: 8, onTap: () => directionsPanel.addWayPointToRoute(item) }] : [];
    },
    leadingActions: (item) => (getMapContext().mapModules.directionsPanel?.isRouteWayPoint(item) ? ['remove_waypoint'] : [])
});
