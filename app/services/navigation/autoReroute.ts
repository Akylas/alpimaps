import { type MapPos, computeDistanceBetween } from '~/utils/geo';

/** ms between two automatic reroute attempts, so a failing one does not run on every fix */
const REROUTE_RETRY_INTERVAL = 30000;
/** ms off route before the first automatic reroute: stepping aside for a moment must cost nothing */
const AUTO_REROUTE_MIN_OFF_ROUTE_TIME = 20000;
/** meters travelled since leaving the route that earn an attempt before that delay is up */
const AUTO_REROUTE_MIN_OFF_ROUTE_DISTANCE = 100;
/** meters to walk from where the last way back was computed before another is worth asking for */
const AUTO_REROUTE_MIN_MOVE = 50;

/**
 * Why an off-route user is not rerouted automatically yet, undefined when they should be. Only when
 * the way back is short; anything further is left to the navigation bar buttons.
 */
export function autoRerouteSkipReason({
    enabled,
    rerouting,
    onDetour,
    now,
    lastAttempt,
    offRouteSince,
    offRouteLocation,
    location,
    lastDetourOrigin,
    target,
    maxDistance,
    hasOfflineRouting
}: {
    enabled: boolean;
    /** one is already running */
    rerouting: boolean;
    onDetour: boolean;
    now: number;
    /** time of the last attempt of this off route spell, 0 when none */
    lastAttempt: number;
    /** time the user left the route, 0 when unknown */
    offRouteSince: number;
    /** where the user left the route */
    offRouteLocation: MapPos;
    location: MapPos;
    /** where the last way back was computed from, until the user is back on the route */
    lastDetourOrigin?: MapPos;
    /** the point of the route the user is sent back to */
    target: { position: MapPos };
    /** meters, the farthest rejoin point worth an automatic reroute */
    maxDistance: number;
    hasOfflineRouting: () => boolean;
}) {
    if (!enabled) {
        return 'disabled';
    }
    if (rerouting) {
        return 'one is already running';
    }
    if (onDetour) {
        return 'already on a detour';
    }
    // a detour that was dropped (left, undone) leaves the user where it was computed: the same place
    // gives the same detour, and the user has already turned it down
    if (lastDetourOrigin) {
        const moved = computeDistanceBetween(lastDetourOrigin, location);
        if (moved < AUTO_REROUTE_MIN_MOVE) {
            return `has not moved since the last way back, ${Math.round(moved)} m`;
        }
    }
    if (now - lastAttempt < REROUTE_RETRY_INTERVAL) {
        return `last attempt was ${Math.round((now - lastAttempt) / 1000)} s ago`;
    }
    // leaving the route for a moment — a photo, a shortcut across a bend, a bad fix — is not being
    // lost, and routing it costs the same battery as routing something the user needs
    if (!lastAttempt) {
        const offRouteFor = offRouteSince ? now - offRouteSince : 0;
        const travelled = offRouteLocation ? computeDistanceBetween(offRouteLocation, location) : 0;
        if (offRouteFor < AUTO_REROUTE_MIN_OFF_ROUTE_TIME && travelled < AUTO_REROUTE_MIN_OFF_ROUTE_DISTANCE) {
            return `off route for only ${Math.round(offRouteFor / 1000)} s and ${Math.round(travelled)} m`;
        }
    }
    if (!target) {
        return 'no rejoin target';
    }
    // straight line, on purpose: it is what we know before routing, and routing is what we are
    // deciding whether to pay for
    const distance = computeDistanceBetween(location, target.position);
    if (distance > maxDistance) {
        return `rejoin point is ${Math.round(distance)} m away`;
    }
    if (!hasOfflineRouting()) {
        // online routing off route is exactly where there is no network: never wait on it silently
        return 'no offline routing';
    }
}
