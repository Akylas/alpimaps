import { describe, expect, it, vi } from 'vitest';

vi.mock('~/helpers/formatter', () => ({ osmicon: (icon: string, small: boolean) => `osm:${icon}:${small}` }));
vi.mock('~/mapModules/ItemFormatter', () => ({ formatter: { geItemIcon: (item: { properties: { class: string } }) => `class-${item.properties.class}` } }));

const { routeOverlayFeatures } = await import('./routeOverlayFeatures');

const point = (lon: number) => ({ type: 'Point', coordinates: [lon, 45] });
const track = {
    type: 'LineString',
    coordinates: [
        [0, 45],
        [1, 45],
        [2, 45],
        [3, 45]
    ]
};

describe('routeOverlayFeatures', () => {
    it('draws nothing for a route without waypoints, steps or ascents', () => {
        expect(routeOverlayFeatures({ route: {}, geometry: track } as any)).toEqual([]);
    });

    it('draws the waypoints that are shown, with their own icon or the one of their class', () => {
        const features = routeOverlayFeatures({
            route: {
                waypoints: [
                    { geometry: point(0), properties: { showOnMap: true, class: 'peak', style: { icon: 'own' } } },
                    { geometry: point(1), properties: { showOnMap: true, class: 'hut' } },
                    { geometry: point(2), properties: { showOnMap: false, class: 'hidden' } }
                ]
            },
            geometry: track
        } as any);
        expect(features.map((feature) => [feature.properties.class, feature.properties.icon])).toEqual([
            ['waypoint', 'own'],
            ['waypoint', 'osm:class-hut:true']
        ]);
        expect(features[1].geometry).toEqual(point(1));
    });

    it('draws a step with its distances only', () => {
        const [feature] = routeOverlayFeatures({
            route: { steps: [{ geometry: point(1), distFromStart: 10, distToEnd: 90, level: 2, distFromStartStr: '10 m', distToEndStr: '90 m', other: 'x' }] },
            geometry: track
        } as any);
        expect(feature).toEqual({
            type: 'Feature',
            geometry: point(1),
            properties: { class: 'step', distFromStart: 10, distToEnd: 90, level: 2, distFromStartStr: '10 m', distToEndStr: '90 m' }
        });
    });

    it('puts the top of an ascent on the track, an index past its end on the last position', () => {
        const features = routeOverlayFeatures({ route: {}, profile: { ascents: [{ highestPointIndex: 1 }, { highestPointIndex: 99 }, { highestPointIndex: -3 }] }, geometry: track } as any);
        expect(features.map((feature) => feature.geometry.coordinates)).toEqual([
            [1, 45],
            [3, 45],
            [0, 45]
        ]);
        expect(features[0].properties).toEqual({ class: 'waypoint', icon: '\uea04', iconSize: 10, iconDx: 0.5, iconDy: -1 });
    });
});
