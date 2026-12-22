import { describe, expect, it } from 'vitest';
import { axisElevations, distanceInterval, elevationInterval, elevationSpace, endLabelCrowded } from './axisMarks';

describe('endLabelCrowded', () => {
    // 3.4 km on 340 px: the end label is 40 px after the 3 km one, and "3.4 km" is wider than that
    it('hides the end label that would touch the step before it', () => {
        expect(endLabelCrowded(3400, 1000, 0.1, 46)).toBe(true);
    });
    it('keeps the end label that has room', () => {
        expect(endLabelCrowded(3800, 1000, 0.1, 46)).toBe(false);
    });
    it('keeps the labels that are a step of the interval', () => {
        expect(endLabelCrowded(3000, 1000, 0.1, 46)).toBe(false);
        expect(endLabelCrowded(2999.8, 1000, 0.1, 46)).toBe(false);
    });
    it('keeps the label while the chart has no size to tell with', () => {
        expect(endLabelCrowded(3400, 1000, 0, 46)).toBe(false);
        expect(endLabelCrowded(3400, 1000, Infinity, 46)).toBe(false);
        expect(endLabelCrowded(3400, 1000, NaN, 46)).toBe(false);
    });
});

describe('axisElevations', () => {
    it('marks the extremes and a round elevation between them', () => {
        expect(axisElevations(1035, 1981)).toEqual([1035, 1500, 1981]);
    });
    it('rounds to what the range allows', () => {
        expect(axisElevations(-50, 50)).toEqual([-50, 0, 50]);
        expect(axisElevations(212, 462)).toEqual([212, 300, 462]);
    });
    it('keeps the extremes alone when no round elevation fits between them', () => {
        expect(axisElevations(212, 214)).toEqual([212, 214]);
    });
    it('marks a flat route once', () => {
        expect(axisElevations(300, 300)).toEqual([300]);
    });
});

describe('elevationSpace', () => {
    it('leaves the plot of a flat route in the middle of the card, not at its foot', () => {
        expect(elevationSpace(6, 250, true)).toEqual({ spaceMin: 17, spaceMax: 17 });
    });
    it('gives a card route as tall as the range the card keeps no room', () => {
        expect(elevationSpace(300, 250, true)).toEqual({ spaceMin: 0, spaceMax: 0 });
        expect(elevationSpace(40, 250, true)).toEqual({ spaceMin: 0, spaceMax: 0 });
    });
    it('keeps the user minimum range on the full chart, over the route', () => {
        expect(elevationSpace(100, 250, false)).toEqual({ spaceMin: 100, spaceMax: 150 });
        expect(elevationSpace(400, 250, false)).toEqual({ spaceMin: 100, spaceMax: 0 });
    });
});

describe('distanceInterval', () => {
    it('takes the least usual step that keeps the labels to their count', () => {
        expect(distanceInterval(12000, 4)).toBe(3000);
        expect(distanceInterval(12100, 4)).toBe(5000);
    });
    it('steps no less than 100 m', () => {
        expect(distanceInterval(200, 4)).toBe(100);
    });
});

describe('elevationInterval', () => {
    it('steps by 50 m while the labels are close', () => {
        expect(elevationInterval(100, 250, 5)).toBe(50);
        expect(elevationInterval(100, 250, 3)).toBe(100);
    });
    it('steps by 100 m once the route is taller than its minimum range', () => {
        expect(elevationInterval(1000, 250, 5)).toBe(200);
        expect(elevationInterval(1260, 250, 5)).toBe(300);
    });
});
