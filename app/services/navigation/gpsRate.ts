import type { RouteProgress } from '~/utils/navigation';

/** ms: gps rate while navigation is auto-paused, just enough to notice we started moving again */
const PAUSED_UPDATE_INTERVAL = 10000;
/** ms: nothing reads the speed of a pause the user asked for, so the dot only has to stay roughly live */
const MANUAL_PAUSED_UPDATE_INTERVAL = 60000;
/** seconds to the next maneuver past which the background gps rate can be slowed down */
const FAR_FROM_MANEUVER_TIME = 60;
/** how much the background rate is slowed down out there */
const FAR_FROM_MANEUVER_INTERVAL_FACTOR = 4;
/** ms: however far the next maneuver is, the map still has to be roughly current */
const MAX_BACKGROUND_UPDATE_INTERVAL = 20000;

/** the watch options of a running navigation, `null` for the user's own, see `NavigationService.getWatchOptions` */
export function navigationWatchOptions({
    paused,
    autoPaused,
    appInBackground,
    updateDistance,
    backgroundInterval
}: {
    paused: boolean;
    autoPaused: boolean;
    appInBackground: boolean;
    /** meters between two fixes, 0 for no filter */
    updateDistance: number;
    backgroundInterval: () => number;
}) {
    if (paused) {
        // an automatic pause has to notice movement to undo itself; a pause the user asked for is
        // undone by the user, so nothing there reads the speed at all
        return { minimumUpdateTime: autoPaused ? PAUSED_UPDATE_INTERVAL : MANUAL_PAUSED_UPDATE_INTERVAL, updateDistance };
    } else if (appInBackground) {
        return { minimumUpdateTime: backgroundInterval(), updateDistance };
    } else {
        // in foreground only the distance filter applies, the rate stays the user's own setting
        return updateDistance > 0 ? { updateDistance } : null;
    }
}

// slowed down when far (in time) from the next maneuver, back to the user's rate well before it
export function backgroundUpdateInterval({ interval, progress, speed, wakeDistance }: { interval: number; progress: RouteProgress; speed: number; wakeDistance: number }) {
    if (!interval || !progress || progress.stale || !(progress.distanceToNextInstruction > 0)) {
        return interval;
    }
    const timeToManeuver = progress.distanceToNextInstruction / Math.max(speed, 1);
    if (timeToManeuver <= FAR_FROM_MANEUVER_TIME || progress.distanceToNextInstruction <= wakeDistance) {
        return interval;
    }
    // never faster than what the user asked for: the cap is there to slow us down, not to speed us up
    return Math.max(interval, Math.min(interval * FAR_FROM_MANEUVER_INTERVAL_FACTOR, MAX_BACKGROUND_UPDATE_INTERVAL));
}
