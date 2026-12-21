import { get } from 'svelte/store';
import type { GeoHandler, GeoLocation } from '~/handlers/GeoHandler';
import { type RouteInstruction, RoutingAction } from '~/models/Item';
import {
    navigationBearingRefreshAngle,
    navigationManeuverRefreshDistance,
    navigationManeuverWakeDistance,
    navigationScreenRefreshInterval,
    navigationSpeedDropWake,
    navigationSpeedDropWakeRatio,
    navigationTurnRefreshAngle,
    navigationTurnRefreshDelay
} from '~/stores/navigationStore';
import { type RouteProgress, angleDifference } from '~/utils/navigation';
import { computeDistanceBetween } from '~/utils/geo';
import { requestScreenRefresh } from '~/utils/screen';

const TAG = '[NavigationService]';

/** how many recent fixes feed the speed median/average */
export const SPEED_WINDOW = 5;
/** m/s: below this average a speed drop means nothing, we are already crawling */
const SPEED_DROP_MIN_AVERAGE = 2;
/** ms between two speed-drop wakes */
const SPEED_DROP_MIN_INTERVAL = 20000;
/**
 * meters: closer than this there is no time to read the screen, waking only shows the middle of the
 * turn. Happens with clustered maneuvers, a roundabout's enter and exit especially.
 */
const MIN_WAKE_LEAD = 30;

/** what the navigation knows, read at the time of each decision */
export interface ScreenRefreshContext {
    geoHandler: GeoHandler;
    appInBackground: boolean;
    /** heading of the last fix, -1 when it had none */
    bearing: number;
    /** speeds of the last fixes, oldest first */
    speeds: number[];
}

/**
 * Decides when an eink or locked screen has to be refreshed while navigating: a maneuver in sight, a
 * turn behind us, a heading or speed change, or just time passing. Owns what those decisions remember.
 */
export class ScreenRefresher {
    private lastWokenInstructionIndex = -1;
    private lastSpeedDropWake = 0;
    private lastScreenRefresh = 0;
    /** the heading the map was last drawn at */
    private lastRefreshBearing = -1;
    /** a maneuver still owed a refresh once it is behind us, -1 when nothing is */
    private pendingTurnRefreshIndex = -1;
    /** where and when that maneuver went behind us, ie what the wait past it is measured from */
    private pendingTurnPassedLocation: GeoLocation = null;
    private pendingTurnPassedTime = 0;

    constructor(private readonly context: () => ScreenRefreshContext) {}

    reset() {
        this.lastWokenInstructionIndex = -1;
        this.lastSpeedDropWake = 0;
        this.lastScreenRefresh = Date.now();
        this.armManeuverRefresh(-1);
        this.lastRefreshBearing = -1;
    }

    // `requestScreenRefresh` throttles itself: only stamp a refresh that happened, else the periodic
    // one is held off
    refresh(reason: string) {
        DEV_LOG && console.log(TAG, 'screen refresh:', reason);
        if (requestScreenRefresh(this.context().geoHandler)) {
            this.lastScreenRefresh = Date.now();
            this.lastRefreshBearing = this.context().bearing;
        }
    }

    /** A maneuver is owed a refresh once it is behind the user, so they see the heading they ended on. */
    private armManeuverRefresh(instructionIndex: number) {
        this.pendingTurnRefreshIndex = instructionIndex;
        this.pendingTurnPassedLocation = null;
        this.pendingTurnPassedTime = 0;
    }

    // roundabouts always turn the user: valhalla's angle is only the few-degree turn *into* the ring
    private turnsTheUser(instruction: RouteInstruction) {
        switch (instruction.a) {
            case RoutingAction.ENTER_ROUNDABOUT:
            case RoutingAction.STAY_ON_ROUNDABOUT:
            case RoutingAction.LEAVE_ROUNDABOUT:
            case RoutingAction.UTURN:
                return true;
        }
        return Math.abs(instruction.angle ?? 0) >= get(navigationTurnRefreshAngle);
    }

    // held until far enough past the maneuver (mid turn the heading still swings); distance works on
    // foot and in a car, the delay setting caps it for a stop just past the turn
    private checkManeuverRefresh(progress: RouteProgress, location: GeoLocation) {
        if (this.pendingTurnRefreshIndex < 0 || !(progress.instructionIndex > this.pendingTurnRefreshIndex)) {
            return false;
        }
        if (!this.pendingTurnPassedLocation) {
            // the fix the maneuver went behind us on, which is what the distance is measured from
            this.pendingTurnPassedLocation = location;
            this.pendingTurnPassedTime = Date.now();
            return false;
        }
        const travelled = computeDistanceBetween(this.pendingTurnPassedLocation, location);
        const waited = Date.now() - this.pendingTurnPassedTime;
        if (travelled < get(navigationManeuverRefreshDistance) && waited < get(navigationTurnRefreshDelay) * 1000) {
            return false;
        }
        const turnIndex = this.pendingTurnRefreshIndex;
        this.armManeuverRefresh(-1);
        this.refresh(`${Math.round(travelled)}m past maneuver ${turnIndex}, new heading`);
        return true;
    }

    check(progress: RouteProgress, speed: number, location: GeoLocation) {
        if (!__ANDROID__) {
            DEV_LOG && console.log(TAG, 'screen refresh skipped: not android');
            return;
        }
        if (!this.context().appInBackground) {
            DEV_LOG && console.log(TAG, 'screen refresh skipped: app is in foreground, the screen is already on');
            return;
        }
        const wakeDistance = get(navigationManeuverWakeDistance);
        // a stale distance to the next maneuver would announce a turn the user is not walking towards
        if (!progress.stale && progress.instruction && progress.distanceToNextInstruction <= wakeDistance) {
            // one wake per maneuver, else it fires again on every fix as we close in
            if (progress.instructionIndex !== this.lastWokenInstructionIndex) {
                this.lastWokenInstructionIndex = progress.instructionIndex;
                // maneuvers come clustered — a roundabout's enter and exit are metres apart — so the
                // index can advance to one we are already on top of. Waking for that shows the middle
                // of the turn, pointing the wrong way, with nothing of what comes after in frame
                const tooClose = progress.distanceToNextInstruction < MIN_WAKE_LEAD;
                // a maneuver that turns us changes what is ahead, so a refresh is owed once it is
                // behind us. So is one we could not usefully announce: that refresh is all the user gets
                this.armManeuverRefresh(tooClose || this.turnsTheUser(progress.instruction) ? progress.instructionIndex : -1);
                if (!tooClose) {
                    this.refresh(`maneuver ${progress.instructionIndex} within ${Math.round(progress.distanceToNextInstruction)}m of ${wakeDistance}m`);
                    return;
                }
                DEV_LOG && console.log(TAG, `maneuver ${progress.instructionIndex} is already ${Math.round(progress.distanceToNextInstruction)}m away, refreshing past it instead`);
            }
        }
        // deliberately not an else: with clustered maneuvers the next one is still inside wakeDistance,
        // and the refresh owed for the one just completed has to happen all the same
        if (this.checkManeuverRefresh(progress, location)) {
            return;
        }

        const { bearing, speeds } = this.context();
        const bearingThreshold = get(navigationBearingRefreshAngle);
        if (bearingThreshold > 0 && this.lastRefreshBearing >= 0 && bearing >= 0) {
            const change = angleDifference(bearing, this.lastRefreshBearing);
            if (change >= bearingThreshold) {
                this.refresh(`heading changed by ${Math.round(change)}° since the last refresh`);
                return;
            }
        }

        if (get(navigationSpeedDropWake) && speeds.length >= SPEED_WINDOW) {
            const average = speeds.reduce((total, value) => total + value, 0) / speeds.length;
            // slowing down usually means a maneuver is coming, but only when we were actually moving
            if (average > SPEED_DROP_MIN_AVERAGE && speed < average * get(navigationSpeedDropWakeRatio)) {
                const now = Date.now();
                if (now - this.lastSpeedDropWake > SPEED_DROP_MIN_INTERVAL) {
                    this.lastSpeedDropWake = now;
                    this.refresh(`speed dropped from ${average.toFixed(1)} to ${speed.toFixed(1)} m/s`);
                    return;
                }
            }
        }

        // nothing eventful, but a long straight still needs the map to catch up now and then
        const interval = get(navigationScreenRefreshInterval);
        if (interval > 0 && Date.now() - this.lastScreenRefresh >= interval * 1000) {
            this.refresh(`periodic, ${interval}s elapsed`);
        }
    }
}
