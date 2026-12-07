import type { MapPos } from '~/utils/geo';
import type { ValhallaProfile as DragProfile } from '~/utils/routing';

export type DragMode = 'live' | 'bird';
export type DragEngine = 'offline' | 'online-public' | 'online-custom';
export type DragModeReason = 'ok' | 'eink' | 'alternatives' | 'online' | 'many-points' | 'long-span' | 'slow-estimate';

export const LIVE_MAX_POINTS = 20000;
export const LIVE_MAX_SPAN_METERS: Record<DragProfile, number> = { pedestrian: 40000, bicycle: 80000, auto: 300000, car: 300000, bus: 300000, truck: 300000, motorcycle: 300000 };
/** The public server never goes live: its entry is only there to type the lookup. */
export const LIVE_MAX_ESTIMATE_MS: Record<DragEngine, number> = { offline: 700, 'online-custom': 1500, 'online-public': 0 };
/** Seed for a compute of 1 km before any is measured: calibrated with the timings logged under DEV_LOG. */
const SEED_MS_PER_KM: Record<DragProfile, number> = { pedestrian: 15, bicycle: 10, auto: 3, car: 3, bus: 3, truck: 3, motorcycle: 3 };
/** Valhalla's cost grows faster than the distance. */
const SPAN_EXPONENT = 1.3;
export const THROTTLE = { minIntervalMs: 120, cooldownFactor: 0.5, maxCooldownMs: 400, minMoveDp: 10 };
/** ms between two live computes: a server that is not the device is asked less often. The public one never goes live. */
export const MIN_INTERVAL_MS: Record<DragEngine, number> = { offline: THROTTLE.minIntervalMs, 'online-custom': 450, 'online-public': 450 };
const MAX_WINDING = 2.5;

export interface DragModeInput {
    /** along the route, between the waypoints around the dragged point */
    spanMeters: number;
    routePointCount: number;
    profile: DragProfile;
    engine: DragEngine;
    /** the last measured compute of the profile, and the span it covered */
    lastCompute?: { ms: number; spanMeters: number };
    singleRoute: boolean;
    eInk: boolean;
}

/** The server setting is typed by hand: `https://Valhalla1.openstreetmap.de/` is the public server too. */
export function isDefaultServer(url: string, defaultUrl: string): boolean {
    const normalize = (value: string) => value.trim().toLowerCase().replace(/\/+$/, '');
    return normalize(url) === normalize(defaultUrl);
}

export function estimateComputeMs(spanMeters: number, profile: DragProfile, lastCompute?: DragModeInput['lastCompute']): number {
    if (lastCompute) {
        return lastCompute.spanMeters > 0 ? lastCompute.ms * Math.pow(spanMeters / lastCompute.spanMeters, SPAN_EXPONENT) : lastCompute.ms;
    }
    return SEED_MS_PER_KM[profile] * Math.pow(spanMeters / 1000, SPAN_EXPONENT);
}

export function chooseDragMode({ eInk, engine, lastCompute, profile, routePointCount, singleRoute, spanMeters }: DragModeInput): { mode: DragMode; estimateMs: number; reason: DragModeReason } {
    const estimateMs = estimateComputeMs(spanMeters, profile, lastCompute);
    const bird = (reason: DragModeReason) => ({ mode: 'bird' as const, estimateMs, reason });
    if (eInk) {
        return bird('eink');
    }
    if (!singleRoute) {
        return bird('alternatives');
    }
    // the public server rate-limits and adds a round trip to each preview
    if (engine === 'online-public') {
        return bird('online');
    }
    if (routePointCount > LIVE_MAX_POINTS) {
        return bird('many-points');
    }
    if (spanMeters > LIVE_MAX_SPAN_METERS[profile]) {
        return bird('long-span');
    }
    if (estimateMs > LIVE_MAX_ESTIMATE_MS[engine]) {
        return bird('slow-estimate');
    }
    return { mode: 'live', estimateMs, reason: 'ok' };
}

export function updateEwma(previous: number, sampleMs: number, alpha = 0.5): number {
    return previous + (sampleMs - previous) * alpha;
}

export interface ComputeState {
    inFlight: boolean;
    /** latest finger position not computed yet, in screen dp and on the map */
    pending: { x: number; y: number; position: MapPos } | null;
    lastStart: { at: number; x: number; y: number } | null;
    /** smoothed duration of the last computes */
    ewmaMs: number;
    lastFinishedAt: number;
    /** ms between two starts, `THROTTLE.minIntervalMs` when absent */
    minIntervalMs?: number;
}
export type NextStep = { action: 'idle' } | { action: 'wait'; ms: number } | { action: 'start' };

/**
 * Single flight, latest wins: while a compute runs nothing starts, its completion asks again.
 * A slow compute gets a longer pause so the UI thread keeps room for parsing the result.
 */
export function nextComputeStep({ ewmaMs, inFlight, lastFinishedAt, lastStart, minIntervalMs = THROTTLE.minIntervalMs, pending }: ComputeState, now: number): NextStep {
    if (inFlight || !pending) {
        return { action: 'idle' };
    }
    if (lastStart && Math.hypot(pending.x - lastStart.x, pending.y - lastStart.y) < THROTTLE.minMoveDp) {
        return { action: 'idle' };
    }
    const cooldown = Math.min(ewmaMs * THROTTLE.cooldownFactor, THROTTLE.maxCooldownMs);
    const startAt = Math.max(lastStart ? lastStart.at + minIntervalMs : 0, lastFinishedAt + cooldown);
    return startAt > now ? { action: 'wait', ms: startAt - now } : { action: 'start' };
}

export interface BirdEstimateInput {
    /** along the current route, between the waypoints around the dragged point */
    oldLegRouteMeters: number;
    /** straight, between the same waypoints */
    oldLegCrowMeters: number;
    /** straight, through the dragged point */
    newCrowMeters: number;
    averageSpeedMps: number;
}

/** What a straight line detour is worth, scaled by how much this leg winds on the real route. */
export function birdEstimate({ averageSpeedMps, newCrowMeters, oldLegCrowMeters, oldLegRouteMeters }: BirdEstimateInput) {
    const winding = Math.min(Math.max(oldLegRouteMeters / Math.max(oldLegCrowMeters, 1), 1), MAX_WINDING);
    const extraMeters = winding * (newCrowMeters - oldLegCrowMeters);
    return { extraMeters, extraSeconds: averageSpeedMps > 0 ? extraMeters / averageSpeedMps : 0 };
}
