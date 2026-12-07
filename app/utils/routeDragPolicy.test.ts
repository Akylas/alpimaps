import { describe, expect, it } from 'vitest';

import {
    type ComputeState,
    type DragModeInput,
    LIVE_MAX_ESTIMATE_MS,
    LIVE_MAX_POINTS,
    LIVE_MAX_SPAN_METERS,
    MIN_INTERVAL_MS,
    THROTTLE,
    birdEstimate,
    chooseDragMode,
    estimateComputeMs,
    isDefaultServer,
    nextComputeStep,
    updateEwma
} from './routeDragPolicy';

const KM = 1000;
const baseInput: DragModeInput = { spanMeters: 5 * KM, routePointCount: 500, profile: 'pedestrian', engine: 'offline', singleRoute: true, eInk: false };

describe('chooseDragMode', () => {
    it('goes live for a short leg on the offline engine', () => {
        expect(chooseDragMode(baseInput)).toMatchObject({ mode: 'live', reason: 'ok' });
    });
    it('goes live on a custom online server', () => {
        expect(chooseDragMode({ ...baseInput, engine: 'online-custom' }).mode).toBe('live');
    });
    it('goes bird on the public online server', () => {
        expect(chooseDragMode({ ...baseInput, engine: 'online-public' })).toMatchObject({ mode: 'bird', reason: 'online' });
    });
    it('goes bird on e-ink', () => {
        expect(chooseDragMode({ ...baseInput, eInk: true })).toMatchObject({ mode: 'bird', reason: 'eink' });
    });
    it('goes bird when alternatives are shown', () => {
        expect(chooseDragMode({ ...baseInput, singleRoute: false })).toMatchObject({ mode: 'bird', reason: 'alternatives' });
    });
    it('goes bird for a heavy polyline, at the limit still live', () => {
        expect(chooseDragMode({ ...baseInput, routePointCount: LIVE_MAX_POINTS })).toMatchObject({ mode: 'live' });
        expect(chooseDragMode({ ...baseInput, routePointCount: LIVE_MAX_POINTS + 1 })).toMatchObject({ mode: 'bird', reason: 'many-points' });
    });
    it('goes bird for a long leg, limit depends on the profile', () => {
        const limit = LIVE_MAX_SPAN_METERS.pedestrian;
        const lastCompute = { ms: 1, spanMeters: limit };
        expect(chooseDragMode({ ...baseInput, spanMeters: limit, lastCompute }).mode).toBe('live');
        expect(chooseDragMode({ ...baseInput, spanMeters: limit + 1, lastCompute })).toMatchObject({ mode: 'bird', reason: 'long-span' });
        expect(chooseDragMode({ ...baseInput, profile: 'auto', spanMeters: limit + 1, lastCompute }).mode).toBe('live');
    });
    it('goes bird when a measured compute predicts too slow', () => {
        const lastCompute = { ms: LIVE_MAX_ESTIMATE_MS.offline, spanMeters: 10 * KM };
        expect(chooseDragMode({ ...baseInput, spanMeters: 20 * KM, lastCompute })).toMatchObject({ mode: 'bird', reason: 'slow-estimate' });
        expect(chooseDragMode({ ...baseInput, spanMeters: 5 * KM, lastCompute }).mode).toBe('live');
    });
    it('is more tolerant of the estimate on a custom online server', () => {
        const lastCompute = { ms: 1000, spanMeters: 10 * KM };
        expect(chooseDragMode({ ...baseInput, spanMeters: 10 * KM, lastCompute }).mode).toBe('bird');
        expect(chooseDragMode({ ...baseInput, spanMeters: 10 * KM, lastCompute, engine: 'online-custom' }).mode).toBe('live');
    });
});

describe('estimateComputeMs', () => {
    it('scales a measured compute with the span, more than linearly', () => {
        const lastCompute = { ms: 200, spanMeters: 10 * KM };
        expect(estimateComputeMs(10 * KM, 'pedestrian', lastCompute)).toBeCloseTo(200);
        expect(estimateComputeMs(20 * KM, 'pedestrian', lastCompute)).toBeGreaterThan(400);
    });
    it('falls back to a seed per profile without measure', () => {
        expect(estimateComputeMs(10 * KM, 'pedestrian')).toBeGreaterThan(0);
        expect(estimateComputeMs(20 * KM, 'pedestrian')).toBeGreaterThan(estimateComputeMs(10 * KM, 'pedestrian'));
    });
    it('does not blow up on a zero span', () => {
        expect(estimateComputeMs(0, 'bicycle', { ms: 100, spanMeters: 0 })).toBe(100);
    });
});

describe('updateEwma', () => {
    it('moves halfway to the sample by default', () => {
        expect(updateEwma(100, 200)).toBe(150);
    });
    it('keeps the previous value with alpha 0 and takes the sample with alpha 1', () => {
        expect(updateEwma(100, 300, 0)).toBe(100);
        expect(updateEwma(100, 300, 1)).toBe(300);
    });
});

describe('nextComputeStep', () => {
    const pending = { x: 100, y: 100, position: { lat: 45, lon: 5 } };
    const idleState: ComputeState = { inFlight: false, pending, lastStart: null, ewmaMs: 0, lastFinishedAt: 0 };
    const now = 10_000;

    it('is idle without a pending position', () => {
        expect(nextComputeStep({ ...idleState, pending: null }, now)).toEqual({ action: 'idle' });
    });
    it('is idle while a compute runs: the completion asks again', () => {
        expect(nextComputeStep({ ...idleState, inFlight: true }, now)).toEqual({ action: 'idle' });
    });
    it('starts at once for the first position', () => {
        expect(nextComputeStep(idleState, now)).toEqual({ action: 'start' });
    });
    it('is idle when the finger barely moved since the last start', () => {
        const state = { ...idleState, lastStart: { at: now - 5000, x: 100 + THROTTLE.minMoveDp - 1, y: 100 } };
        expect(nextComputeStep(state, now)).toEqual({ action: 'idle' });
    });
    it('waits for the minimum interval after the last start', () => {
        const state = { ...idleState, lastStart: { at: now - 20, x: 0, y: 0 } };
        expect(nextComputeStep(state, now)).toEqual({ action: 'wait', ms: THROTTLE.minIntervalMs - 20 });
    });
    it('waits the interval of the state when it has one: a server that is not ours is asked less often', () => {
        const state = { ...idleState, minIntervalMs: MIN_INTERVAL_MS['online-custom'], lastStart: { at: now - 200, x: 0, y: 0 } };
        expect(nextComputeStep(state, now)).toEqual({ action: 'wait', ms: MIN_INTERVAL_MS['online-custom'] - 200 });
    });
    it('keeps the offline engine at the default interval', () => {
        expect(MIN_INTERVAL_MS.offline).toBe(THROTTLE.minIntervalMs);
        expect(MIN_INTERVAL_MS['online-custom']).toBeGreaterThan(MIN_INTERVAL_MS.offline);
    });
    it('waits a share of the compute time after the last finish, capped', () => {
        const slow = { ...idleState, ewmaMs: 2000, lastStart: { at: now - 1000, x: 0, y: 0 }, lastFinishedAt: now - 10 };
        expect(nextComputeStep(slow, now)).toEqual({ action: 'wait', ms: THROTTLE.maxCooldownMs - 10 });
        const fast = { ...idleState, ewmaMs: 100, lastStart: { at: now - 1000, x: 0, y: 0 }, lastFinishedAt: now - 10 };
        expect(nextComputeStep(fast, now)).toEqual({ action: 'wait', ms: 100 * THROTTLE.cooldownFactor - 10 });
    });
    it('starts once both delays elapsed', () => {
        const state = { ...idleState, ewmaMs: 100, lastStart: { at: now - 1000, x: 0, y: 0 }, lastFinishedAt: now - 500 };
        expect(nextComputeStep(state, now)).toEqual({ action: 'start' });
    });
});

describe('birdEstimate', () => {
    it('adds almost nothing on a straight road', () => {
        const { extraMeters } = birdEstimate({ oldLegRouteMeters: 1000, oldLegCrowMeters: 1000, newCrowMeters: 1100, averageSpeedMps: 1 });
        expect(extraMeters).toBeCloseTo(100);
    });
    it('scales the new legs by the winding of the old one', () => {
        const { extraMeters, extraSeconds } = birdEstimate({ oldLegRouteMeters: 2000, oldLegCrowMeters: 1000, newCrowMeters: 1500, averageSpeedMps: 2 });
        expect(extraMeters).toBeCloseTo(1000);
        expect(extraSeconds).toBeCloseTo(500);
    });
    it('clamps the winding at 2.5', () => {
        const { extraMeters } = birdEstimate({ oldLegRouteMeters: 10_000, oldLegCrowMeters: 1000, newCrowMeters: 2000, averageSpeedMps: 1 });
        expect(extraMeters).toBeCloseTo(2500);
    });
    it('does not produce NaN for a zero length leg or speed', () => {
        const estimate = birdEstimate({ oldLegRouteMeters: 0, oldLegCrowMeters: 0, newCrowMeters: 500, averageSpeedMps: 0 });
        expect(Number.isFinite(estimate.extraMeters)).toBe(true);
        expect(Number.isFinite(estimate.extraSeconds)).toBe(true);
    });
});

describe('isDefaultServer', () => {
    const defaultUrl = 'https://valhalla1.openstreetmap.de';
    it('is the default url', () => {
        expect(isDefaultServer(defaultUrl, defaultUrl)).toBe(true);
    });
    it('ignores the case, a trailing slash and spaces: the setting is typed by hand', () => {
        expect(isDefaultServer('https://Valhalla1.openstreetmap.de', defaultUrl)).toBe(true);
        expect(isDefaultServer(' https://valhalla1.openstreetmap.de/ ', defaultUrl)).toBe(true);
    });
    it('is another server otherwise', () => {
        expect(isDefaultServer('https://valhalla.example.org', defaultUrl)).toBe(false);
        expect(isDefaultServer('http://valhalla1.openstreetmap.de', defaultUrl)).toBe(false);
    });
});
