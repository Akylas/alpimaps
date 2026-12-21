import { getRhumbLineBearing } from '~/helpers/geolib';
import { type MapPos, computeDistanceBetween } from '~/utils/geo';
import type { NavigationProfileTuning, RouteProgress } from '~/utils/navigation';

/** fraction of the screen height that lies ahead of the user, given the navigation focus offset */
const AHEAD_SCREEN_FRACTION = 0.75;
/** fraction of the *full* screen width a point must stay within, ie 80% of the half width; the rest is margin */
const LATERAL_SCREEN_FRACTION = 0.4;
/** vertices of the current leg the framing looks at, so its cost does not follow the route's density */
const LEG_FRAME_SAMPLES = 20;

export interface LegFrame {
    forward: number;
    lateral: number;
}

// Look-ahead only covers road straight ahead: the leg's vertices give the forward and lateral
// ground the zoom must satisfy. Null when crawling a long stretch (would zoom out too far).
export function legFrameRequirement({
    progress,
    speed,
    positions,
    location,
    bearing,
    tuning
}: {
    progress: RouteProgress;
    speed: number;
    /** the polyline the progress is measured against: the detour's while on one */
    positions: MapPos[];
    location: MapPos;
    bearing: number;
    tuning: NavigationProfileTuning;
}): LegFrame | null {
    const instruction = progress.instruction;
    if (!positions || !instruction || progress.stale || !location || bearing < 0) {
        return null;
    }
    if (speed < tuning.slowSpeed && progress.distanceToNextInstruction > tuning.longStretch) {
        return null;
    }
    const size = positions.length;
    // on a detour the maneuvers and the polyline are the detour's, so the index has to be too
    const fromIndex = progress.onDetour ? progress.detourIndex : progress.onPathIndex;
    const toIndex = Math.min(instruction.index, size - 1);
    if (size < 2 || fromIndex < 0 || toIndex <= fromIndex) {
        return null;
    }
    // every vertex of the leg, but at most LEG_FRAME_SAMPLES of them: a dense track would otherwise
    // cost thousands of distances per fix for an answer a handful of points already gives
    const step = Math.max(1, Math.ceil((toIndex - fromIndex) / LEG_FRAME_SAMPLES));
    let forward = 0;
    let lateral = 0;
    const measure = (index: number) => {
        const vertex = positions[index];
        const distance = computeDistanceBetween(location, vertex);
        if (!(distance > 0)) {
            return;
        }
        // the map is drawn heading up, so "ahead" and "to the side" are relative to where we go
        const angle = (getRhumbLineBearing(location, vertex) - bearing) * Math.PI * (1 / 180);
        forward = Math.max(forward, distance * Math.cos(angle));
        lateral = Math.max(lateral, Math.abs(distance * Math.sin(angle)));
    };
    for (let index = fromIndex + step; index < toIndex; index += step) {
        measure(index);
    }
    // the maneuver itself, always: the step rarely divides the leg evenly, and the end of the leg is
    // the one point this whole computation exists to keep on screen
    measure(toIndex);
    return forward > 0 || lateral > 0 ? { forward, lateral } : null;
}

/**
 * The zoom that fits `lookAheadMeters` ahead, and the leg when there is one, on a screen that shows
 * `metersPerScreenWidth` at `currentZoom`. The most demanding constraint wins, so the leg can only widen the view.
 */
export function zoomToFrameMeters({ lookAheadMeters, legFrame, currentZoom, metersPerScreenWidth, aspect }: { lookAheadMeters: number; legFrame: LegFrame; currentZoom: number; metersPerScreenWidth: number; aspect: number }) {
    const metersAhead = metersPerScreenWidth * aspect * AHEAD_SCREEN_FRACTION;
    const metersLateral = metersPerScreenWidth * LATERAL_SCREEN_FRACTION;
    let zoom = currentZoom + Math.log2(metersAhead / lookAheadMeters);
    if (legFrame?.forward > 0) {
        zoom = Math.min(zoom, currentZoom + Math.log2(metersAhead / legFrame.forward));
    }
    if (legFrame?.lateral > 0) {
        zoom = Math.min(zoom, currentZoom + Math.log2(metersLateral / legFrame.lateral));
    }
    return zoom;
}
