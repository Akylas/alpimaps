/** Moves what Valhalla's `trace_attributes` says of a route from the points of the shape it matched to the points of the route. Pure: nothing here may import NativeScript. */
import { computeDistanceBetween } from '~/utils/geo';

interface Point {
    lat: number;
    lon: number;
}

interface ShapeEdge {
    begin_shape_index?: number;
    end_shape_index?: number;
}

/** m from the first point to each one. */
function cumulativeDistances(points: Point[]) {
    const distances = [0];
    for (let index = 1; index < points.length; index++) {
        distances.push(distances[index - 1] + computeDistanceBetween(points[index - 1], points[index]));
    }
    return distances;
}

/** The index of the value closest to `target`, in values that only grow. */
function closestIndex(values: number[], target: number) {
    let low = 0;
    let high = values.length - 1;
    while (low < high) {
        const middle = (low + high) >> 1;
        if (values[middle] < target) {
            low = middle + 1;
        } else {
            high = middle;
        }
    }
    return low > 0 && target - values[low - 1] < values[low] - target ? low - 1 : low;
}

/**
 * The shape indices of the edges count the points of the matched shape, which are not the points of the route sent to be matched
 * (a track of 228 points came back as a shape of 682): the profile and everything laid on it are indexed on the route's. An edge is put
 * where its shape point is on the route, by the share of the length it is at.
 */
export function edgesOnRoutePoints<T extends ShapeEdge>(edges: T[], matched: Point[], route: Point[]): T[] {
    if (!matched?.length || !route?.length || matched.length === route.length) {
        return edges;
    }
    const matchedDistances = cumulativeDistances(matched);
    const routeDistances = cumulativeDistances(route);
    const matchedLength = matchedDistances[matchedDistances.length - 1];
    const routeLength = routeDistances[routeDistances.length - 1];
    if (!(matchedLength > 0 && routeLength > 0)) {
        return edges;
    }
    const onRoute = (shapeIndex: number) => (shapeIndex >= 0 && shapeIndex < matched.length ? closestIndex(routeDistances, (matchedDistances[shapeIndex] / matchedLength) * routeLength) : shapeIndex);
    return edges.map((edge) =>
        edge.begin_shape_index === undefined && edge.end_shape_index === undefined
            ? edge
            : { ...edge, begin_shape_index: onRoute(edge.begin_shape_index), end_shape_index: onRoute(edge.end_shape_index) }
    );
}
