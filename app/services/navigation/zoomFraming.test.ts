import { describe, expect, it, vi } from 'vitest';

vi.mock('~/helpers/geolib', () => ({
    getRhumbLineBearing: (from: { lat: number; lon: number }, to: { lat: number; lon: number }) => ((Math.atan2(to.lon - from.lon, to.lat - from.lat) * 180) / Math.PI + 360) % 360
}));

const { legFrameRequirement, zoomToFrameMeters } = await import('./zoomFraming');

const TEN_METERS = 0.00009;
const tuning = { distance: 1, slowSpeed: 0.7, longStretch: 1000 };
// a road going north, a vertex every 10 m
const positions = Array.from({ length: 41 }, (_, index) => ({ lat: 45 + index * TEN_METERS, lon: 5 }));
const location = positions[0];

function frame(overrides: Record<string, any> = {}) {
    const { progress, ...rest } = overrides;
    return legFrameRequirement({
        progress: { onPathIndex: 0, instruction: { index: 40 } as any, distanceToNextInstruction: 400, ...progress },
        speed: 5,
        positions,
        location,
        bearing: 0,
        tuning,
        ...rest
    });
}

describe('legFrameRequirement', () => {
    it('measures the ground ahead up to the maneuver, and none to the side on a straight road heading north', () => {
        const result = frame();
        expect(result.forward).toBeGreaterThan(395);
        expect(result.forward).toBeLessThan(405);
        expect(result.lateral).toBeLessThan(1);
    });

    it('turns the ground to the side when the user heads another way', () => {
        const result = frame({ bearing: 90 });
        expect(result.lateral).toBeGreaterThan(395);
        expect(result.forward).toBeLessThan(1);
    });

    it('frames nothing without a maneuver, a heading, a position or a fresh progress', () => {
        expect(frame({ progress: { instruction: undefined } })).toBeNull();
        expect(frame({ bearing: -1 })).toBeNull();
        expect(frame({ location: undefined })).toBeNull();
        expect(frame({ positions: undefined })).toBeNull();
        expect(frame({ progress: { stale: true } })).toBeNull();
    });

    it('frames nothing when the maneuver is not ahead of the user on the polyline', () => {
        expect(frame({ progress: { onPathIndex: 40 } })).toBeNull();
        expect(frame({ progress: { onPathIndex: -1 } })).toBeNull();
    });

    it('does not frame a long stretch while crawling', () => {
        expect(frame({ speed: 0.5, progress: { distanceToNextInstruction: 1500 } })).toBeNull();
        expect(frame({ speed: 0.5, progress: { distanceToNextInstruction: 500 } })).not.toBeNull();
    });

    it('reads the index of the detour while on one', () => {
        expect(frame({ progress: { onPathIndex: 40, onDetour: true, detourIndex: 0 } })).not.toBeNull();
        expect(frame({ progress: { onPathIndex: 0, onDetour: true, detourIndex: 40 } })).toBeNull();
    });
});

describe('zoomToFrameMeters', () => {
    const screen = { currentZoom: 15, metersPerScreenWidth: 400, aspect: 2 };

    it('zooms out by one level when twice the ground ahead is wanted', () => {
        // 400 * 2 * 0.75 = 600 m ahead fit at zoom 15
        expect(zoomToFrameMeters({ ...screen, lookAheadMeters: 600, legFrame: null })).toBeCloseTo(15);
        expect(zoomToFrameMeters({ ...screen, lookAheadMeters: 1200, legFrame: null })).toBeCloseTo(14);
    });

    it('lets the leg widen the view, never narrow it', () => {
        expect(zoomToFrameMeters({ ...screen, lookAheadMeters: 600, legFrame: { forward: 1200, lateral: 0 } })).toBeCloseTo(14);
        // 400 * 0.4 = 160 m to the side fit at zoom 15
        expect(zoomToFrameMeters({ ...screen, lookAheadMeters: 600, legFrame: { forward: 0, lateral: 320 } })).toBeCloseTo(14);
        expect(zoomToFrameMeters({ ...screen, lookAheadMeters: 600, legFrame: { forward: 300, lateral: 80 } })).toBeCloseTo(15);
    });
});
