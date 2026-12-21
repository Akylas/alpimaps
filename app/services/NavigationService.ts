import Observable from '@nativescript-community/observable';
import { Application, ApplicationEventData } from '@nativescript/core';
import { get } from 'svelte/store';
import { type GeoHandler, type GeoLocation, type Session, UserLocationdEvent } from '~/handlers/GeoHandler';
import { getMapContext } from '~/mapModules/MapModule';
import type { ValhallaProfile } from '~/utils/routing';
import { IItem, Item, RoutingAction } from '~/models/Item';
import { NavigationDetour, NavigationRoute, positionsToGeoJSONLine } from '~/services/navigation/NavigationRoute';
import { packageService } from '~/services/PackageService';
import {
    NavigationState,
    NavigationStats,
    navigationAutoPause,
    navigationAutoPauseDelay,
    navigationAutoPauseSpeed,
    navigationAutoReroute,
    navigationAutoRerouteMaxDistance,
    navigationAutoZoom,
    navigationBackgroundUpdateInterval,
    navigationDetour,
    navigationFinishedRide,
    navigationGpsUpdateDistance,
    navigationItem,
    navigationLocation,
    navigationManeuverWakeDistance,
    navigationOffRouteDistance,
    navigationOffRouteFixes,
    navigationOriginalItem,
    navigationProgress,
    navigationRecordMode,
    navigationRecordStats,
    navigationRejoinTarget,
    navigationRerouting,
    navigationState,
    navigationStats,
    navigationZoomDenseManeuverDistance,
    navigationZoomFactor,
    navigationZoomLookAhead,
    navigationZoomManeuverFrameRatio,
    navigationZoomManeuverVisibleDistance,
    navigationZoomMax,
    navigationZoomMaxLookAhead,
    navigationZoomMin,
    navigationZoomMinLookAhead
} from '~/stores/navigationStore';
import { watchingLocation } from '~/stores/mapStore';
import { SPEED_WINDOW, ScreenRefresher } from '~/services/navigation/ScreenRefresher';
import { type LegFrame, legFrameRequirement, zoomToFrameMeters } from '~/services/navigation/zoomFraming';
import { computeDistanceBetween, fromPosition } from '~/utils/geo';
import {
    NavigationProfileTuning,
    OffRouteDetector,
    RouteProgress,
    chooseRejoinTarget,
    computeNavigationLookAhead,
    isNavigableRoute,
    navigationProfileTuning
} from '~/utils/navigation';
import { instructionsFromResult } from '~/utils/routing';
import { requestScreenRefresh } from '~/utils/screen';

const TAG = '[NavigationService]';

export const NavigationStateEvent = 'navigationState';
export const NavigationProgressEvent = 'navigationProgress';
export const NavigationArrivedEvent = 'navigationArrived';
/** fired on the transitions only, with the progress of the fix that decided it */
export const NavigationOffRouteEvent = 'navigationOffRoute';
/** a detour or a whole new route was applied, `data.auto` telling whether the user asked for it */
export const NavigationReroutedEvent = 'navigationRerouted';

/** ignore zoom changes smaller than this so the camera does not hunt */
const ZOOM_MIN_DELTA = 0.25;
/** zooming out must hold for this many fixes: otherwise the view pops out the instant a turn completes */
const ZOOM_OUT_HOLD_FIXES = 3;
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
/** meters from the end at which we consider the route done */
const ARRIVAL_DISTANCE = 30;
/** ms between two automatic reroute attempts, so a failing one does not run on every fix */
const REROUTE_RETRY_INTERVAL = 30000;
/** ms off route before the first automatic reroute: stepping aside for a moment must cost nothing */
const AUTO_REROUTE_MIN_OFF_ROUTE_TIME = 20000;
/** meters travelled since leaving the route that earn an attempt before that delay is up */
const AUTO_REROUTE_MIN_OFF_ROUTE_DISTANCE = 100;

export class NavigationService extends Observable {
    geoHandler: GeoHandler;

    /** never the selected item itself, so a reroute cannot rewrite the user's own route */
    private route: NavigationRoute = null;
    /** how the route is travelled decides what counts as far and as slow, see `navigationProfileTuning` */
    private mProfileTuning: NavigationProfileTuning = null;
    private speeds: number[] = [];
    private currentZoom = 0;
    private zoomOutHoldCount = 0;
    private belowPauseSpeedSince = 0;
    private autoPaused = false;
    private arrived = false;
    private listening = false;
    /** owns everything about where the user is relative to the route, and whether they left it */
    private readonly offRouteDetector = new OffRouteDetector(() => ({ distance: get(navigationOffRouteDistance), fixes: get(navigationOffRouteFixes) }));
    /** decides when the screen is refreshed, and remembers what it needs between two fixes */
    private readonly screen = new ScreenRefresher(() => ({ geoHandler: this.geoHandler, appInBackground: this.appInBackground, bearing: this.lastBearing, speeds: this.speeds }));
    private wasOffRoute = false;
    /** where the user left the route, so we can tell going astray from stepping aside */
    private offRouteLocation: GeoLocation = null;
    /** one reroute at a time, and never one per fix while the last one is still failing */
    private rerouting = false;
    private lastRerouteAttempt = 0;
    /** time of the last fix acted on, so one replayed by a watch restart can be told from a new one */
    private lastFixTime = 0;
    /** background gps rate currently registered, so a restart only happens when it actually changes */
    private currentBackgroundInterval = 0;
    /** heading of the last fix */
    private lastBearing = -1;
    /** so stopping navigation does not leave the gps running when it was off beforehand */
    private wasWatchingBeforeStart = false;

    get state() {
        return get(navigationState);
    }
    get isNavigating() {
        return this.state !== NavigationState.IDLE;
    }
    get navigatedItem() {
        return this.route?.item;
    }
    get navigationRoute() {
        return this.route;
    }
    private get userLocationModule() {
        return getMapContext().mapModule('userLocation');
    }
    /** valhalla profile the route was computed with, which a reroute has to match */
    private get routeProfile(): ValhallaProfile {
        return this.route?.item?.properties?.route?.type ?? 'pedestrian';
    }
    /** cached: the profile cannot change under a running navigation, and `reset` clears it */
    private get profileTuning() {
        if (!this.mProfileTuning) {
            this.mProfileTuning = navigationProfileTuning(this.routeProfile);
        }
        return this.mProfileTuning;
    }
    private get appInBackground() {
        return this.geoHandler?.appInBackground;
    }

    onServiceLoaded(geoHandler: GeoHandler) {
        this.geoHandler = geoHandler;
    }
    onServiceUnloaded() {
        if (this.isNavigating) {
            this.stop();
        }
        this.geoHandler = null;
    }

    canNavigate(item: Item) {
        return isNavigableRoute(item) && !!item.instructions?.length;
    }

    /** @param record keep the track of this navigation, to save it as a ride: the record mode when not said */
    async start(item: Item, { record = get(navigationRecordMode) === 'record' } = {}) {
        if (!this.canNavigate(item)) {
            throw new Error('not_navigable_route');
        }
        if (this.isNavigating) {
            await this.stop();
        }
        DEV_LOG && console.log(TAG, 'start', item.id);
        this.route = new NavigationRoute(item);
        DEV_LOG && console.log(TAG, 'start: route of', this.route.activePositions.length, 'points, first', JSON.stringify(this.route.activePositions[0]), 'last', JSON.stringify(this.route.activePositions[this.route.activePositions.length - 1]));
        this.reset();

        const userLocationModule = this.userLocationModule;
        // the user asked to navigate, so getting a location is part of the request. Remember whether
        // they were already watching, so stopping puts the gps back the way we found it
        this.wasWatchingBeforeStart = get(watchingLocation);

        // state first: the geo handler answers from it (`needsBackgroundLocation`), else startWatch tears
        // down the foreground service. Listening first also means no fix is missed
        this.listen();
        navigationItem.set(item);
        this.setState(NavigationState.RUNNING);

        try {
            // now, in foreground: android 14 refuses to start a location foreground service from the
            // background. Before the watch, so the service already holds the location grant
            this.geoHandler.showForegroundNotification();

            // one start, at the navigation cadence: a start then restart registers extra watches
            await userLocationModule.startWatchLocation({ force: true });
            userLocationModule.navigationMode = true;

            // stopped while the watch was starting: a session now would never be stopped
            // the live stats and the ride are both made of the session
            if ((record || get(navigationRecordStats)) && this.isNavigating) {
                // one left from before (restored paused after the app was killed) is not this navigation's: it would swallow its fixes
                this.geoHandler.discardRestoredSession();
                if (!this.geoHandler.isSessionRunning()) {
                    await this.geoHandler.startSession(undefined, { recordTrack: record });
                }
            }
        } catch (error) {
            // the state is already RUNNING: take a half started navigation back down
            await this.stop();
            throw error;
        }
    }

    /** Stops or resumes keeping the track of the running navigation; the live stats go on either way. */
    async setRecordTrack(record: boolean) {
        if (!this.isNavigating) {
            return;
        }
        if (this.geoHandler.isSessionRunning()) {
            this.geoHandler.setRecordTrack(record);
        } else if (record) {
            await this.geoHandler.startSession(undefined, { recordTrack: true });
        }
    }

    async stop() {
        if (!this.isNavigating) {
            return;
        }
        DEV_LOG && console.log(TAG, 'stop, watching before teardown:', this.geoHandler.isWatching());
        const userLocationModule = this.userLocationModule;
        const keepWatching = this.wasWatchingBeforeStart;
        // what was navigated, as the user chose it: a full reroute replaced `route` with its own
        const navigated = this.route?.originalItem ?? this.route?.item;
        let session: Session | undefined;
        // best effort: whatever fails, the gps and the stores must still end up in a sane state
        try {
            this.unlisten();
            // stopWatch does not drop it while navigating
            this.geoHandler.hideForegroundNotification();
            // the session may have ended by itself (the gps turned off): its track is the navigation's all the same
            session = this.geoHandler.isSessionRunning() ? this.geoHandler.stopSession() : this.geoHandler.takeEndedSession();
            if (userLocationModule) {
                userLocationModule.navigationZoom = 0;
                userLocationModule.navigationMode = false;
            }
            this.route = null;
            this.reset();
            navigationItem.set(null);
            navigationOriginalItem.set(null);
            navigationDetour.set(null);
            navigationProgress.set(null);
            navigationLocation.set(null);
            navigationStats.set(null);
        } catch (error) {
            console.error(TAG, 'error while stopping navigation', error, error.stack);
        } finally {
            this.setState(NavigationState.IDLE);
            this.wasWatchingBeforeStart = false;
            // the track it recorded is a ride: the app saves it
            if (session?.locs?.length) {
                navigationFinishedRide.set({ session, route: navigated });
            }
            try {
                // always stop first, then put back only what the user had running before we started.
                // Restarting from a known stopped state is the only way to be sure nothing lingers
                this.geoHandler.stopWatch();
                if (keepWatching) {
                    await this.geoHandler.startWatch();
                }
            } catch (error) {
                console.error(TAG, 'error restoring the watch', error, error.stack);
            }
            userLocationModule?.syncWatchingState();
            DEV_LOG && console.log(TAG, 'stopped, keepWatching:', keepWatching, 'watching now:', this.geoHandler.isWatching());
        }
    }

    // the gps keeps running slowly: an auto-pause must notice movement, and the dot stays live
    async pause(auto = false) {
        if (this.state !== NavigationState.RUNNING) {
            return;
        }
        DEV_LOG && console.log(TAG, 'pause', auto);
        this.autoPaused = auto;
        this.belowPauseSpeedSince = 0;
        if (this.geoHandler.isSessionRunning()) {
            this.geoHandler.pauseSession();
        }
        const userLocationModule = this.userLocationModule;
        if (userLocationModule) {
            userLocationModule.navigationZoom = 0;
        }
        this.setState(NavigationState.PAUSED);
        await this.restartWatch();
    }

    // not `geoHandler.restartWatch`: it gives up when nothing runs, and `pauseSession` stops the watch
    restartWatch() {
        return this.geoHandler?.startWatch();
    }

    async resume() {
        if (this.state !== NavigationState.PAUSED) {
            return;
        }
        DEV_LOG && console.log(TAG, 'resume');
        this.autoPaused = false;
        this.belowPauseSpeedSince = 0;
        this.zoomOutHoldCount = 0;
        if (this.geoHandler.isSessionPaused()) {
            this.geoHandler.resumeSession();
        }
        const userLocationModule = this.userLocationModule;
        if (userLocationModule) {
            userLocationModule.navigationMode = true;
        }
        this.setState(NavigationState.RUNNING);
        await this.restartWatch();
    }

    toggle() {
        return this.state === NavigationState.PAUSED ? this.resume() : this.pause();
    }

    private reset() {
        this.mProfileTuning = null;
        this.speeds = [];
        this.currentZoom = 0;
        this.zoomOutHoldCount = 0;
        this.belowPauseSpeedSince = 0;
        this.autoPaused = false;
        this.arrived = false;
        this.offRouteDetector.reset();
        this.wasOffRoute = false;
        this.rerouting = false;
        this.lastRerouteAttempt = 0;
        this.offRouteLocation = null;
        navigationRejoinTarget.set(null);
        navigationRerouting.set(false);
        this.lastFixTime = 0;
        this.currentBackgroundInterval = 0;
        this.screen.reset();
        this.lastBearing = -1;
    }

    private setState(state: NavigationState) {
        DEV_LOG && console.log(TAG, 'setState', state);
        navigationState.set(state);
        this.notify({ eventName: NavigationStateEvent, object: this, data: state });
    }

    private listen() {
        if (this.listening) {
            return;
        }
        this.listening = true;
        // listening on the module rather than the geo handler means we run before it moves the
        // camera, so the zoom we compute here is applied on this fix and not the next one
        this.geoHandler.on(UserLocationdEvent, this.onLocation, this);
        // Application.on(Application.backgroundEvent, this.onAppBackground, this);
        // Application.on(Application.foregroundEvent, this.onAppForeground, this);
    }
    private unlisten() {
        if (!this.listening) {
            return;
        }
        this.listening = false;
        this.geoHandler?.off(UserLocationdEvent, this.onLocation, this);
        // Application.off(Application.backgroundEvent, this.onAppBackground, this);
        // Application.off(Application.foregroundEvent, this.onAppForeground, this);
    }

    // private onAppBackground(args: ApplicationEventData) {
    //     this.restartWatch();
    // }
    // private onAppForeground(args: ApplicationEventData) {
    //     this.restartWatch();
    // }

    // RAISES the background gps rate (a maneuver must be noticed with the screen off); paused lowers it
    public getWatchOptions(navigating = this.isNavigating) {
        if (!navigating) {
            return {};
        }
        const updateDistance = get(navigationGpsUpdateDistance);
        if (this.state === NavigationState.PAUSED) {
            // an automatic pause has to notice movement to undo itself; a pause the user asked for is
            // undone by the user, so nothing there reads the speed at all
            return { minimumUpdateTime: this.autoPaused ? PAUSED_UPDATE_INTERVAL : MANUAL_PAUSED_UPDATE_INTERVAL, updateDistance };
        } else if (this.appInBackground) {
            return { minimumUpdateTime: this.backgroundUpdateInterval(), updateDistance };
        } else {
            // in foreground only the distance filter applies, the rate stays the user's own setting
            return updateDistance > 0 ? { updateDistance } : null;
        }
    }

    // slowed down when far (in time) from the next maneuver, back to the user's rate well before it
    private backgroundUpdateInterval() {
        const interval = get(navigationBackgroundUpdateInterval);
        const progress = get(navigationProgress);
        if (!interval || !progress || progress.stale || !(progress.distanceToNextInstruction > 0)) {
            return interval;
        }
        const timeToManeuver = progress.distanceToNextInstruction / Math.max(this.medianSpeed(), 1);
        if (timeToManeuver <= FAR_FROM_MANEUVER_TIME || progress.distanceToNextInstruction <= get(navigationManeuverWakeDistance)) {
            return interval;
        }
        // never faster than what the user asked for: the cap is there to slow us down, not to speed us up
        return Math.max(interval, Math.min(interval * FAR_FROM_MANEUVER_INTERVAL_FACTOR, MAX_BACKGROUND_UPDATE_INTERVAL));
    }

    // only on a change: restarting the watch every fix costs more than the fixes it saves
    private updateBackgroundInterval() {
        if (this.state !== NavigationState.RUNNING) {
            return;
        }
        if (!this.appInBackground) {
            // back in the user's hands: the rate is theirs again. Nothing else restarts the watch on a
            // foreground/background change while navigating, so this is where the two rates swap over
            if (this.currentBackgroundInterval) {
                DEV_LOG && console.log(TAG, 'back in foreground, restoring the foreground gps rate');
                this.currentBackgroundInterval = 0;
                this.restartWatch();
            }
            return;
        }
        const interval = this.backgroundUpdateInterval();
        if (interval === this.currentBackgroundInterval) {
            return;
        }
        DEV_LOG && console.log(TAG, 'background gps rate', this.currentBackgroundInterval, '->', interval);
        this.currentBackgroundInterval = interval;
        this.restartWatch();
    }

    private onLocation(event: any) {
        try {
            const location: GeoLocation = event.location;
            if (!location || !this.isNavigating) {
                return;
            }
            // a fresh watch replays the last fix: acting on it twice can wake the screen, which
            // restarts the watch and replays it again
            const fixTime = location.elapsedBoot ?? location.timestamp;
            if (this.geoHandler.watchJustRestarted) {
                this.geoHandler.watchJustRestarted = false;
                if (fixTime <= this.lastFixTime) {
                    DEV_LOG && console.log(TAG, 'ignoring the fix a watch restart replayed');
                    return;
                }
            }
            DEV_LOG && console.log(TAG, 'fix', location.provider, 'state', this.state, 'speed', location.speed, 'fixTime', fixTime, 'previous', this.lastFixTime);
            this.lastFixTime = fixTime;
            navigationLocation.set(location);
            if (location.bearing >= 0) {
                this.lastBearing = location.bearing;
            }
            const speed = location.speed >= 0 ? location.speed : 0;
            this.speeds.push(speed);
            if (this.speeds.length > SPEED_WINDOW) {
                this.speeds.shift();
            }

            if (this.state === NavigationState.PAUSED) {
                DEV_LOG && console.log(TAG, 'paused: fix not measured against the route, auto paused', this.autoPaused);
                // only thing left to do while paused is notice that we started moving again
                if (this.autoPaused && speed > get(navigationAutoPauseSpeed)) {
                    this.resume();
                }
                return;
            }

            const progress = this.computeProgress(location);
            navigationProgress.set(progress);
            this.notify({ eventName: NavigationProgressEvent, object: this, data: progress });

            // nothing to do when no session runs
            this.geoHandler.updateSessionWithLoc(location);
            if (get(navigationRecordStats)) {
                this.publishStats();
            }

            this.checkOffRoute(progress, location);
            this.updateZoom(progress);
            this.checkArrival(progress);
            this.screen.check(progress, speed, location);
            this.checkAutoPause(speed);
            this.updateBackgroundInterval();
        } catch (error) {
            console.error(TAG, 'onLocation', error, error.stack);
        }
    }

    private computeProgress(location: GeoLocation): RouteProgress {
        const route = this.route;
        let state = this.offRouteDetector.update(location, route.activePositions);
        if (route.hasDetour) {
            const done = route.shouldDropDetour(state, location, this.offRouteDetector.toleranceFor(location));
            // leaving the detour too: the user is not taking it, so stop measuring against it and go
            // back to the plain off-route handling, which can offer them another one
            if (done || state.offRoute) {
                DEV_LOG && console.log(TAG, done ? 'detour done' : 'detour left', 'resuming the route at', route.detour.rejoinIndex);
                this.setDetour(null, route.detour.rejoinIndex);
                state = this.offRouteDetector.update(location, route.activePositions);
            }
        }
        // while off route the figures keep coming from where the user left the route: blanking the whole
        // bar is worse than showing what is left from a point they can see on the map
        return route.progressFrom(state, location);
    }

    /**
     * Swapping the detour in or out changes the polyline everything is projected against, so the
     * detector has to be told: its indices refer to the old one and mean nothing on the new one.
     */
    private setDetour(detour: NavigationDetour, resumeIndex = -1) {
        DEV_LOG && console.log(TAG, 'setDetour', detour ? `detour of ${detour.positions.length} points, rejoin at ${detour.rejoinIndex}` : `none, detector restarts from ${resumeIndex}`, 'base points', this.route?.positions?.length);
        if (detour) {
            this.route.setDetour(detour);
            this.offRouteDetector.reset();
        } else {
            this.route.clearDetour();
            this.offRouteDetector.resetTo(resumeIndex);
        }
        navigationDetour.set(detour);
    }

    /** The transitions are what the ui and the reroute care about, not the per-fix state. */
    private checkOffRoute(progress: RouteProgress, location: GeoLocation) {
        const offRoute = !!progress.offRoute;
        // the way back is worth keeping current while off route: it is both drawn on the map and what
        // a reroute is computed to, and it moves as the user does
        navigationRejoinTarget.set(offRoute ? this.rejoinTargetFor(progress) : null);
        if (offRoute !== this.wasOffRoute) {
            this.wasOffRoute = offRoute;
            // both are what the automatic reroute measures its own patience against
            this.offRouteLocation = offRoute ? location : null;
            if (!offRoute) {
                this.lastRerouteAttempt = 0;
            }
            DEV_LOG && console.log(TAG, offRoute ? 'off route by' : 'back on route, was', Math.round(progress.distanceFromRoute ?? 0), 'm near index', progress.onPathIndex);
            this.notify({ eventName: NavigationOffRouteEvent, object: this, data: progress });
            if (__ANDROID__ && this.appInBackground) {
                // leaving the route is exactly the moment the user needs to see the screen without asking
                this.screen.refresh(offRoute ? 'went off route' : 'back on route');
            }
        }
        if (offRoute) {
            this.checkAutoReroute(location);
        }
    }

    /** Where an off-route user is being sent back to, on the base route rather than on any detour. */
    private rejoinTargetFor(progress: RouteProgress) {
        const route = this.route;
        if (!route || route.hasDetour) {
            return null;
        }
        return chooseRejoinTarget({
            positions: route.positions,
            instructions: route.item.instructions,
            fromIndex: progress.onPathIndex,
            closestIndex: progress.closestIndex
        });
    }

    // only when the way back is short; anything further is left to the navigation bar buttons
    private checkAutoReroute(location: GeoLocation) {
        if (!get(navigationAutoReroute)) {
            DEV_LOG && console.log(TAG, 'auto reroute skipped, disabled');
            return;
        }
        if (this.rerouting) {
            DEV_LOG && console.log(TAG, 'auto reroute skipped, one is already running');
            return;
        }
        if (this.route?.hasDetour) {
            DEV_LOG && console.log(TAG, 'auto reroute skipped, already on a detour');
            return;
        }
        const now = Date.now();
        if (now - this.lastRerouteAttempt < REROUTE_RETRY_INTERVAL) {
            DEV_LOG && console.log(TAG, 'auto reroute skipped, last attempt was', Math.round((now - this.lastRerouteAttempt) / 1000), 's ago');
            return;
        }
        // leaving the route for a moment — a photo, a shortcut across a bend, a bad fix — is not being
        // lost, and routing it costs the same battery as routing something the user needs
        if (!this.lastRerouteAttempt) {
            const offRouteFor = this.offRouteDetector.offRouteSince ? now - this.offRouteDetector.offRouteSince : 0;
            const travelled = this.offRouteLocation ? computeDistanceBetween(this.offRouteLocation, location) : 0;
            if (offRouteFor < AUTO_REROUTE_MIN_OFF_ROUTE_TIME && travelled < AUTO_REROUTE_MIN_OFF_ROUTE_DISTANCE) {
                DEV_LOG && console.log(TAG, 'auto reroute skipped, off route for only', Math.round(offRouteFor / 1000), 's and', Math.round(travelled), 'm');
                return;
            }
        }
        const target = get(navigationRejoinTarget);
        if (!target) {
            DEV_LOG && console.log(TAG, 'auto reroute skipped, no rejoin target');
            return;
        }
        // straight line, on purpose: it is what we know before routing, and routing is what we are
        // deciding whether to pay for
        const distance = computeDistanceBetween(location, target.position);
        if (distance > get(navigationAutoRerouteMaxDistance)) {
            DEV_LOG && console.log(TAG, 'auto reroute skipped, rejoin point is', Math.round(distance), 'm away');
            return;
        }
        if (!packageService.offlineRoutingSearchService()) {
            // online routing off route is exactly where there is no network: never wait on it silently
            DEV_LOG && console.log(TAG, 'auto reroute skipped, no offline routing');
            return;
        }
        this.lastRerouteAttempt = now;
        this.backToRoute(true).catch((error) => console.error(TAG, 'auto reroute failed', error, error.stack));
    }

    /** valhalla profile and costing options of the route being followed, so a reroute matches it */
    private routingOptionsForCurrentRoute() {
        return { profile: this.routeProfile, costingOptions: this.route?.item?.route?.costing_options };
    }

    /**
     * Routes from where the user is back onto the route, as a detour: the route itself is left alone,
     * and the detour is dropped by itself once they are back on it.
     */
    async backToRoute(auto = false) {
        const route = this.route;
        const location = get(navigationLocation);
        const target = get(navigationRejoinTarget);
        if (!route || !location || !target || this.rerouting) {
            return false;
        }
        const { costingOptions, profile } = this.routingOptionsForCurrentRoute();
        this.rerouting = true;
        navigationRerouting.set(true);
        try {
            DEV_LOG && console.log(TAG, 'back to route', auto ? '(auto)' : '(asked)', 'to index', target.index);
            const { instructions, positions, totalDistance, totalTime } = await packageService.computeRoute({
                points: [{ lat: location.lat, lon: location.lon }, target.position],
                profile,
                costingOptions
            });
            // the user walks while we compute, and a late fix can put them back on the route: a way back they no longer need must not apply
            if (!this.isNavigating || this.route !== route || !this.offRouteDetector.offRoute) {
                DEV_LOG && console.log(TAG, 'back to route dropped, no longer needed');
                return false;
            }
            this.setDetour({ positions, instructions: instructionsFromResult(instructions), rejoinIndex: target.index, totalDistance, totalTime });
            this.notify({ eventName: NavigationReroutedEvent, object: this, data: { auto, kind: 'detour' } });
            if (__ANDROID__ && this.appInBackground) {
                this.screen.refresh('rerouted back to the route');
            }
            return true;
        } finally {
            this.rerouting = false;
            navigationRerouting.set(false);
        }
    }

    /**
     * Recomputes the whole route from here to the destination. The user's own route is kept aside,
     * still drawn, and put back by `undoReroute`.
     */
    async rerouteToDestination() {
        const route = this.route;
        const location = get(navigationLocation);
        const destination = route?.destination;
        if (!route || !location || !destination || this.rerouting) {
            return false;
        }
        const { costingOptions, profile } = this.routingOptionsForCurrentRoute();
        this.rerouting = true;
        navigationRerouting.set(true);
        try {
            DEV_LOG && console.log(TAG, 'rerouting to the destination');
            const {
                instructions: raw,
                positions,
                totalDistance,
                totalTime
            } = await packageService.computeRoute({
                points: [{ lat: location.lat, lon: location.lon }, destination],
                profile,
                costingOptions
            });
            if (!this.isNavigating || this.route !== route) {
                return false;
            }
            const item: IItem = {
                type: 'Feature',
                properties: {
                    ...route.item.properties,
                    // an id would make it look like a saved item to everything that keys on one
                    id: undefined,
                    name: route.item.properties?.name,
                    route: { ...route.item.properties?.route, totalTime, totalDistance }
                },
                geometry: positionsToGeoJSONLine(positions),
                route: { ...route.item.route, totalTime, totalDistance, waypoints: undefined, steps: undefined },
                instructions: instructionsFromResult(raw)
            };
            route.replaceBase(item, positions);
            this.offRouteDetector.reset();
            navigationDetour.set(null);
            navigationOriginalItem.set(route.originalItem);
            navigationItem.set(item);
            this.notify({ eventName: NavigationReroutedEvent, object: this, data: { auto: false, kind: 'route' } });
            if (__ANDROID__ && this.appInBackground) {
                this.screen.refresh('rerouted to the destination');
            }
            return true;
        } finally {
            this.rerouting = false;
            navigationRerouting.set(false);
        }
    }

    // only for data that does not touch the geometry, so cached positions stay valid (not `replaceBase`)
    async updateNavigatedItem(data: Partial<IItem>) {
        const route = this.route;
        if (!route?.item) {
            return null;
        }
        const item = route.item;
        // no id: never saved, the in-memory item is all there is
        const updated = item.id !== undefined ? await getMapContext().mapModule('items').updateItem(item, data) : Object.assign(item, data);
        // navigation may have stopped or rerouted while we were computing
        if (this.route !== route) {
            return null;
        }
        route.item = updated;
        navigationItem.set(updated);
        return updated;
    }

    /** Puts back what was being navigated before the last reroute, detour or full route. */
    undoReroute() {
        const route = this.route;
        if (!route) {
            return false;
        }
        if (route.hasDetour) {
            this.setDetour(null, route.detour.rejoinIndex);
            return true;
        }
        if (route.originalItem) {
            const original = route.originalItem;
            route.replaceBase(original);
            route.originalItem = null;
            this.offRouteDetector.reset();
            navigationOriginalItem.set(null);
            navigationItem.set(original);
            return true;
        }
        return false;
    }

    private publishStats() {
        const session = this.geoHandler.getCurrentSession();
        if (!session) {
            navigationStats.set(null);
            return;
        }
        navigationStats.set({
            duration: this.geoHandler.getCurrentSessionChrono(),
            distance: session.distance,
            currentSpeed: session.currentSpeed,
            averageSpeed: session.averageSpeed,
            altitudeGain: session.altitudeGain,
            altitudeNegative: session.altitudeNegative
        } as NavigationStats);
    }

    private medianSpeed() {
        if (!this.speeds.length) {
            return 0;
        }
        const sorted = [...this.speeds].sort((a, b) => a - b);
        return sorted[Math.floor(sorted.length / 2)];
    }

    private updateZoom(progress: RouteProgress) {
        if (!get(navigationAutoZoom)) {
            DEV_LOG && console.log(TAG, 'zoom: auto zoom disabled');
            return;
        }
        const speed = this.medianSpeed();
        // off route the maneuver distances describe a point the user is walking away from: let the
        // speed alone decide how much road to frame until they are back on it
        const onRoute = progress.stale ? { onPathIndex: progress.onPathIndex } : progress;
        const lookAhead = this.computeLookAhead(onRoute, speed);
        const legFrame = this.legFrameRequirement(onRoute, speed);
        const zoom = this.zoomToFrame(lookAhead, legFrame);
        if (zoom === null) {
            DEV_LOG && console.log(TAG, 'zoom: could not measure the map', lookAhead);
            return;
        }
        const target = Math.min(Math.max(zoom, get(navigationZoomMin)), get(navigationZoomMax));
        const current = this.currentZoom || getMapContext().getMap()?.camera().zoom() || target;
        const delta = target - current;
        DEV_LOG &&
            console.log(
                TAG,
                'zoom',
                JSON.stringify({
                    speed: Math.round(speed * 10) / 10,
                    profile: this.routeProfile,
                    toNext: Math.round(progress.distanceToNextInstruction),
                    toFollowing: Math.round(progress.distanceToFollowingInstruction),
                    lookAhead: Math.round(lookAhead),
                    legForward: legFrame ? Math.round(legFrame.forward) : null,
                    legLateral: legFrame ? Math.round(legFrame.lateral) : null,
                    raw: Math.round(zoom * 100) / 100,
                    target: Math.round(target * 100) / 100,
                    current: Math.round(current * 100) / 100,
                    delta: Math.round(delta * 100) / 100,
                    following: this.userLocationModule?.userFollow
                })
            );
        if (Math.abs(delta) < ZOOM_MIN_DELTA) {
            this.zoomOutHoldCount = 0;
            return;
        }
        if (delta < 0 && ++this.zoomOutHoldCount < ZOOM_OUT_HOLD_FIXES) {
            DEV_LOG && console.log(TAG, 'zoom: holding zoom out', this.zoomOutHoldCount, '/', ZOOM_OUT_HOLD_FIXES);
            return;
        }
        this.zoomOutHoldCount = 0;
        this.currentZoom = target;
        const userLocationModule = this.userLocationModule;
        if (userLocationModule) {
            DEV_LOG && console.log(TAG, 'zoom: applying', target);
            userLocationModule.navigationZoom = target;
        }
    }

    /** The framed distance, with every distance setting scaled to how the route is travelled. */
    private computeLookAhead(progress: RouteProgress, speed: number) {
        const distanceFactor = this.profileTuning.distance;
        return computeNavigationLookAhead({
            speed,
            distanceToNextInstruction: progress.distanceToNextInstruction,
            distanceToFollowingInstruction: progress.distanceToFollowingInstruction,
            lookAheadSeconds: get(navigationZoomLookAhead),
            // a time based look ahead already follows the speed, so the profile only scales distances
            denseManeuverDistance: get(navigationZoomDenseManeuverDistance) * distanceFactor,
            maneuverVisibleDistance: get(navigationZoomManeuverVisibleDistance) * distanceFactor,
            minLookAhead: get(navigationZoomMinLookAhead) * distanceFactor,
            maxLookAhead: get(navigationZoomMaxLookAhead) * distanceFactor,
            maneuverFrameRatio: get(navigationZoomManeuverFrameRatio),
            zoomFactor: get(navigationZoomFactor)
        });
    }

    private legFrameRequirement(progress: RouteProgress, speed: number) {
        return legFrameRequirement({ progress, speed, positions: this.route?.activePositions, location: get(navigationLocation), bearing: this.lastBearing, tuning: this.profileTuning });
    }

    // measures what the map shows rather than modelling the screen (density/tile size independent)
    private zoomToFrame(lookAheadMeters: number, legFrame: LegFrame) {
        const map = getMapContext().getMap();
        if (!map || !(lookAheadMeters > 0)) {
            return null;
        }
        const { height, width } = map.size();
        if (!width || !height) {
            return null;
        }
        const camera = map.camera();
        const y = height / 2;
        // measured horizontally at mid screen, where the navigation tilt distorts the least
        const left = fromPosition(camera.screenToMap(width * 0.25, y));
        const right = fromPosition(camera.screenToMap(width * 0.75, y));
        const metersPerScreenWidth = computeDistanceBetween(left, right) * 2;
        if (!(metersPerScreenWidth > 0)) {
            return null;
        }
        return zoomToFrameMeters({ lookAheadMeters, legFrame, currentZoom: camera.zoom(), metersPerScreenWidth, aspect: height / width });
    }

    private checkArrival(progress: RouteProgress) {
        // off route the figures are the last on-route ones, and a detour ends at the rejoin point, not
        // at the destination: neither is in a position to say the route is done
        if (this.arrived || progress.onPathIndex === -1 || progress.stale || progress.onDetour) {
            return;
        }
        // both branches check the distance left to the *end of the route*: a route that comes back along
        // itself can put a FINISH maneuver within arm's reach of a point kilometres from the end, and
        // announcing an arrival there is exactly what this rules out
        const nearEnd = progress.remainingDistance <= ARRIVAL_DISTANCE;
        const finishing = progress.instruction?.a === RoutingAction.FINISH && progress.distanceToNextInstruction <= ARRIVAL_DISTANCE && nearEnd;
        const atEnd = !progress.instruction && nearEnd;
        if (finishing || atEnd) {
            this.arrived = true;
            this.notify({ eventName: NavigationArrivedEvent, object: this, data: this.route?.item });
            if (__ANDROID__) {
                requestScreenRefresh(this.geoHandler);
            }
        }
    }

    private checkAutoPause(speed: number) {
        if (!get(navigationAutoPause)) {
            this.belowPauseSpeedSince = 0;
            return;
        }
        if (speed > get(navigationAutoPauseSpeed)) {
            this.belowPauseSpeedSince = 0;
            return;
        }
        const now = Date.now();
        if (!this.belowPauseSpeedSince) {
            this.belowPauseSpeedSince = now;
            return;
        }
        if (now - this.belowPauseSpeedSince >= get(navigationAutoPauseDelay) * 1000) {
            this.pause(true);
        }
    }
}

export const navigationService = new NavigationService();
