import { describe, expect, it } from 'vitest';
import { edgesOnRoutePoints } from './shapeMatch';

/** A straight line north, a point every `step` degrees. */
const line = (count: number, step: number) => Array.from({ length: count }, (_, index) => ({ lat: 45 + index * step, lon: 6 }));

describe('edgesOnRoutePoints', () => {
    it('lays the edges of a denser matched shape on the points of the route', () => {
        // 11 route points, the match returns 31: its index 15 is the middle of the route, which is the route's point 5
        const route = line(11, 0.003);
        const matched = line(31, 0.001);
        const edges = edgesOnRoutePoints(
            [
                { begin_shape_index: 0, end_shape_index: 15 },
                { begin_shape_index: 15, end_shape_index: 30 }
            ],
            matched,
            route
        );
        expect(edges).toEqual([
            { begin_shape_index: 0, end_shape_index: 5 },
            { begin_shape_index: 5, end_shape_index: 10 }
        ]);
    });

    it('never goes past the last point of the route', () => {
        const route = line(228, 0.003);
        const matched = line(682, 0.001);
        const [edge] = edgesOnRoutePoints([{ begin_shape_index: 100, end_shape_index: 681 }], matched, route);
        expect(edge.end_shape_index).toBe(route.length - 1);
    });

    it('keeps the other fields and the edges that were not placed', () => {
        const route = line(11, 0.003);
        const matched = line(31, 0.001);
        const edges = edgesOnRoutePoints([{ sac_scale: 2, begin_shape_index: 0, end_shape_index: 15 }, { sac_scale: 1 }], matched, route);
        expect(edges).toEqual([{ sac_scale: 2, begin_shape_index: 0, end_shape_index: 5 }, { sac_scale: 1 }]);
    });

    it('leaves the edges alone when the match has the points of the route', () => {
        const route = line(11, 0.003);
        const edges = [{ begin_shape_index: 0, end_shape_index: 7 }];
        expect(edgesOnRoutePoints(edges, line(11, 0.003), route)).toBe(edges);
    });

    it('leaves the edges alone when there is no shape to measure on', () => {
        const edges = [{ begin_shape_index: 0, end_shape_index: 7 }];
        expect(edgesOnRoutePoints(edges, undefined, line(11, 0.003))).toBe(edges);
    });
});
