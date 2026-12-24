import { describe, expect, it, vi } from 'vitest';

vi.mock('~/features/trains/TransitousService', () => ({ isRailMode: (mode: string) => ['REGIONAL_RAIL', 'HIGHSPEED_RAIL'].includes(mode) }));
vi.mock('~/helpers/locale', () => ({ lc: (key: string) => key }));

import type { TransitousItinerary, TransitousLeg, TransitousPlace } from '~/features/trains/TransitousService';
import { TIGHT_CHANGE_SECONDS, buildTimelineStops, changeCount, changeSeconds, fastestIndex, hasTightChange, isTightChange, journeyFacts, legBlockWidths, legName } from '~/features/trains/journey';

const place = (name: string, extra: Partial<TransitousPlace> = {}): TransitousPlace => ({ name, lat: 0, lon: 0, ...extra });
const at = (time: string) => `2026-12-18T${time}:00Z`;
const leg = (mode: string, start: string, end: string, extra: Partial<TransitousLeg> = {}): TransitousLeg => ({
    mode,
    from: place('a'),
    to: place('b'),
    startTime: at(start),
    endTime: at(end),
    duration: (Date.parse(at(end)) - Date.parse(at(start))) / 1000,
    realTime: false,
    ...extra
});
const journey = (legs: TransitousLeg[]): TransitousItinerary => ({
    startTime: legs[0].startTime,
    endTime: legs[legs.length - 1].endTime,
    duration: (Date.parse(legs[legs.length - 1].endTime) - Date.parse(legs[0].startTime)) / 1000,
    transfers: 0,
    legs
});

// walk, TER, 11 min at Bourgoin, TER, walk
const oneChange = journey([
    leg('WALK', '18:33', '18:42'),
    leg('REGIONAL_RAIL', '18:42', '19:20', { to: place('Bourgoin-Jallieu') }),
    leg('REGIONAL_RAIL', '19:31', '19:59', { from: place('Bourgoin-Jallieu'), to: place('Lyon Part-Dieu') }),
    leg('WALK', '19:59', '20:05')
]);
const direct = journey([leg('WALK', '18:25', '18:31'), leg('REGIONAL_RAIL', '18:31', '19:39', { from: place('Grenoble', { track: 'B' }) }), leg('WALK', '19:39', '19:45')]);

describe('changes', () => {
    it('counts the transports after the first', () => {
        expect(changeCount(direct)).toBe(0);
        expect(changeCount(oneChange)).toBe(1);
    });
    it('a walk only has none', () => {
        expect(changeCount(journey([leg('WALK', '18:00', '18:10')]))).toBe(0);
    });
    it('times the change from one transport to the next, walking included', () => {
        expect(changeSeconds(oneChange, 1)).toBe(11 * 60);
        const walked = journey([leg('REGIONAL_RAIL', '18:00', '18:30'), leg('WALK', '18:30', '18:34'), leg('BUS', '18:40', '19:00')]);
        expect(changeSeconds(walked, 0)).toBe(10 * 60);
    });
    it('has no change after the last transport', () => {
        expect(changeSeconds(oneChange, 2)).toBeNull();
        expect(changeSeconds(oneChange, 0)).toBeNull();
    });
    it('is tight under the threshold only', () => {
        expect(isTightChange(TIGHT_CHANGE_SECONDS - 1)).toBe(true);
        expect(isTightChange(TIGHT_CHANGE_SECONDS)).toBe(false);
        expect(hasTightChange(oneChange)).toBe(false);
        const tight = journey([leg('REGIONAL_RAIL', '19:00', '19:20'), leg('REGIONAL_RAIL', '19:26', '19:50')]);
        expect(hasTightChange(tight)).toBe(true);
    });
});

describe('fastest', () => {
    it('is the shortest, the earliest arrival on a tie', () => {
        const slow = { ...direct, duration: 5000 };
        const quick = { ...direct, duration: 4000, endTime: at('19:50') };
        const quickEarlier = { ...direct, duration: 4000, endTime: at('19:45') };
        expect(fastestIndex([slow, quick, quickEarlier])).toBe(2);
    });
    it('says nothing when there is no choice', () => {
        expect(fastestIndex([direct])).toBe(-1);
        expect(fastestIndex([])).toBe(-1);
    });
});

describe('legBlockWidths', () => {
    it('shares the width by duration, the gaps kept', () => {
        const widths = legBlockWidths([600, 1200, 600], 358, 3, 26);
        expect(widths[1]).toBeCloseTo(widths[0] * 2);
        expect(widths.reduce((sum, width) => sum + width, 0) + 2 * 3).toBeCloseTo(358);
    });
    it('keeps a short leg readable and shrinks the others', () => {
        const widths = legBlockWidths([60, 6000, 60], 358, 3, 26);
        expect(widths[0]).toBe(26);
        expect(widths[2]).toBe(26);
        expect(widths.reduce((sum, width) => sum + width, 0) + 2 * 3).toBeCloseTo(358);
    });
    it('gives no width to nothing', () => {
        expect(legBlockWidths([], 358, 3, 26)).toEqual([]);
        expect(legBlockWidths([0, 0], 358, 3, 26)).toEqual([26, 26]);
    });
});

describe('journeyFacts', () => {
    const now = Date.parse(at('18:19'));
    it('says direct, when it leaves and the track', () => {
        expect(journeyFacts(direct, { now, fastest: true })).toEqual({ fastest: true, changes: 0, leavesIn: 6, track: 'B', late: 0, tight: false });
    });
    it('leaves now when it has started', () => {
        expect(journeyFacts(direct, { now: Date.parse(at('18:25')), fastest: false }).leavesIn).toBe(0);
        expect(journeyFacts(direct, { now: Date.parse(at('18:30')), fastest: false }).leavesIn).toBe(0);
    });
    it('does not count down an hour or more ahead', () => {
        expect(journeyFacts(direct, { now: Date.parse(at('17:00')), fastest: false }).leavesIn).toBeNull();
    });
    it('reads the lateness of the first transport in whole minutes', () => {
        const late = journey([
            leg('REGIONAL_RAIL', '18:50', '20:14', { from: place('Grenoble', { departure: at('18:50'), scheduledDeparture: at('18:43') }) })
        ]);
        expect(journeyFacts(late, { now, fastest: false }).late).toBe(7);
    });
    it('flags the tight change', () => {
        const tight = journey([leg('REGIONAL_RAIL', '19:00', '19:20'), leg('REGIONAL_RAIL', '19:26', '19:50')]);
        expect(journeyFacts(tight, { now, fastest: false })).toMatchObject({ changes: 1, tight: true });
    });
});

describe('legName', () => {
    it('is the product, not the trip', () => {
        expect(legName(leg('REGIONAL_RAIL', '18:00', '19:00', { displayName: 'TER 857773' }))).toBe('TER');
        expect(legName(leg('COACH', '18:00', '19:00', { displayName: 'FlixBus N1709' }))).toBe('FlixBus');
    });
    it('is the line of a bus or a tram', () => {
        expect(legName(leg('BUS', '18:00', '19:00', { displayName: 'C5 Grenoble', routeShortName: 'C5' }))).toBe('C5');
    });
    it('has none for walking', () => {
        expect(legName(leg('WALK', '18:00', '18:10'))).toBe('');
    });
});

describe('buildTimelineStops', () => {
    const from = { name: 'Your location' };
    const to = { name: 'Lyon Bellecour' };
    it('lists a point between every two legs', () => {
        const stops = buildTimelineStops(oneChange, from, to);
        expect(stops.map((stop) => stop.name)).toEqual(['Your location', 'b', 'Bourgoin-Jallieu', 'Lyon Part-Dieu', 'Lyon Bellecour']);
        expect(stops[0].after).toBe(oneChange.legs[0]);
        expect(stops[2].before).toBe(oneChange.legs[1]);
        expect(stops[2].after).toBe(oneChange.legs[2]);
        expect(stops[2].arrival).toBe(at('19:20'));
        expect(stops[2].departure).toBe(at('19:31'));
    });
    it('puts the time to change where the first transport ends', () => {
        const stops = buildTimelineStops(oneChange, from, to);
        expect(stops[2].change).toEqual({ seconds: 11 * 60, tight: false });
        expect(stops.filter((stop) => stop.change)).toHaveLength(1);
    });
});
