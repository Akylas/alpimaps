import { describe, expect, it } from 'vitest';
import { axisElevations } from './axisMarks';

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
