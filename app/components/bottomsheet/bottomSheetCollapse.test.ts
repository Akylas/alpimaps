import { describe, expect, it } from 'vitest';
import { collapseAt, planCollapse } from './bottomSheetCollapse';

// header 118, actions 60, profile card 246: the route sheet's real steps
const ROUTE_STEPS = [0, 118, 178, 424];
const HEADER = 118;

describe('planCollapse', () => {
    it('lowers the profile step and everything above it by the header', () => {
        const { collapse, steps } = planCollapse([...ROUTE_STEPS, 560, 700], 3, HEADER);
        expect(steps).toEqual([0, 118, 178, 306, 442, 582]);
        expect(collapse).toEqual({ height: 118, start: 178, end: 306 });
    });

    it('leaves the steps alone without a profile card', () => {
        const { collapse, steps } = planCollapse([0, 118, 178], -1, HEADER);
        expect(steps).toEqual([0, 118, 178]);
        expect(collapse).toBeNull();
    });

    it('leaves the steps alone when the card step is not past the actions', () => {
        expect(planCollapse(ROUTE_STEPS, 2, HEADER).collapse).toBeNull();
    });

    it('leaves the steps alone when the card is not taller than the header', () => {
        const { collapse, steps } = planCollapse([0, 118, 178, 300], 3, HEADER);
        expect(steps).toEqual([0, 118, 178, 300]);
        expect(collapse).toBeNull();
    });

    it('does not change the steps it is given', () => {
        const input = [...ROUTE_STEPS];
        planCollapse(input, 3, HEADER);
        expect(input).toEqual(ROUTE_STEPS);
    });
});

describe('collapseAt', () => {
    const collapse = { height: 118, start: 178, end: 306 };

    it('keeps everything up to the actions step, and for no collapse', () => {
        expect(collapseAt(0, collapse)).toEqual({ shift: 0, opacity: 1 });
        expect(collapseAt(178, collapse)).toEqual({ shift: 0, opacity: 1 });
        expect(collapseAt(250, null)).toEqual({ shift: 0, opacity: 1 });
    });

    it('has moved the content and faded the header from the profile step on', () => {
        expect(collapseAt(306, collapse)).toEqual({ shift: 118, opacity: 0 });
        expect(collapseAt(900, collapse)).toEqual({ shift: 118, opacity: 0 });
    });

    it('is linear in between', () => {
        expect(collapseAt(242, collapse)).toEqual({ shift: 59, opacity: 0.5 });
    });

    it('is a switch on arrival in discrete mode', () => {
        expect(collapseAt(242, collapse, true)).toEqual({ shift: 0, opacity: 1 });
        expect(collapseAt(306, collapse, true)).toEqual({ shift: 118, opacity: 0 });
    });
});
