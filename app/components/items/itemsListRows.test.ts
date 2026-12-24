import { describe, expect, it } from 'vitest';
import { type Formats, activityIcon, groupStats, matchesQuery, routeStats } from './itemsListRows';

const formats: Formats = { distance: (meters) => `${meters / 1000} km`, duration: (seconds) => `${seconds / 60} min`, elevation: (meters) => `${meters} m` };

describe('routeStats', () => {
    it('says the distance, the time and the climb of a route with a profile', () => {
        expect(routeStats({ route: { totalDistance: 7100, totalTime: 7920 }, profile: { max: 2000, dplus: 1021, dmin: -900 } }, formats)).toEqual(['7.1 km', '132 min', '+1021 m']);
    });

    it('reads the climb of a route without a profile from what its file said, and its length in kilometers', () => {
        expect(routeStats({ route: {}, properties: { distance: 12, ascent: 640 } }, formats)).toEqual(['12 km', '+640 m']);
    });

    it('leaves out what it does not know', () => {
        expect(routeStats({ route: { totalDistance: 3500 } }, formats)).toEqual(['3.5 km']);
        expect(routeStats({}, formats)).toEqual([]);
    });
});

describe('matchesQuery', () => {
    it('finds the title or the group, whatever the case', () => {
        expect(matchesQuery('Lac Blanc loop', undefined, 'blanc')).toBe(true);
        expect(matchesQuery('Tour', 'Huts', 'HUT')).toBe(true);
        expect(matchesQuery('Tour', 'Huts', 'lake')).toBe(false);
    });

    it('matches everything for an empty query', () => {
        expect(matchesQuery('Tour', undefined, '  ')).toBe(true);
    });

    it('ignores accents on both sides', () => {
        expect(matchesQuery('Col des Montets', undefined, 'montèts')).toBe(true);
        expect(matchesQuery('Flégère', undefined, 'flegere')).toBe(true);
    });
});

describe('groupStats', () => {
    it('adds the length, the time, the climb and the descent of a group', () => {
        expect(groupStats({ totalDistance: 12000, totalTime: 3600, dplus: 800, dmin: -750 }, formats)).toEqual(['12 km', '60 min', '+800 m', '-750 m']);
    });

    it('leaves out the zeros', () => {
        expect(groupStats({ totalDistance: 0, totalTime: 0, dplus: 0, dmin: 0 }, formats)).toEqual([]);
    });
});

describe('activityIcon', () => {
    it('is a hiker for walking, a runner for running, a bike for cycling and mountains for the rough ones', () => {
        expect(activityIcon('pedestrian', 'normal')).toBe('ph-person-simple-hike');
        expect(activityIcon('pedestrian', 'running')).toBe('ph-person-simple-run');
        expect(activityIcon('pedestrian', 'mountainairing')).toBe('ph-mountains');
        expect(activityIcon('pedestrian', 'trail')).toBe('ph-tree-evergreen');
        expect(activityIcon('bicycle', 'road')).toBe('ph-person-simple-bike');
        expect(activityIcon('bicycle', 'enduro')).toBe('ph-mountains');
    });
});
