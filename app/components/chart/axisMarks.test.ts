import { describe, expect, it } from 'vitest';
import { axisElevations, elevationSpace } from './axisMarks';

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
