import { GPS, GenericGeoLocation, Options as GeolocationOptions } from '@nativescript-community/gps';
import { check, isPermResultAuthorized, request } from '@nativescript-community/perms';
import { confirm } from '@nativescript-community/ui-dialogs';
import { AndroidActivityResultEventData, AndroidApplication, Application, ApplicationEventData, ApplicationSettings, CoreTypes, EventData, Utils } from '@nativescript/core';
import { SDK_VERSION } from '@nativescript/core/utils';
import { bind } from 'helpful-decorators/dist-src/bind';
import { writable } from 'svelte/store';
import { formatDistance, formatDuration } from '~/helpers/formatter';
import { lc } from '~/helpers/locale';
import type { BgService as AndroidBgService } from '~/services/android/BgService';
import { BgServiceCommon } from '~/services/BgService.common';
import { Handler } from './Handler';
import { navigationService } from '~/services/NavigationService';
import { navigationFinishedRide } from '~/stores/navigationStore';
import { getBGServiceInstance } from '~/services/BgService';

// The iOS settings URL opens nothing useful on a Mac: the privacy pane is addressed by its own scheme. The first is
// System Settings' (macOS 13+), the second the older name, which newer systems still redirect.
const MAC_LOCATION_SETTINGS_URLS = [
    'x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension?Privacy_LocationServices',
    'x-apple.systempreferences:com.apple.preference.security?Privacy_LocationServices'
];

function openMacSettingsUrl(index: number): Promise<boolean> {
    if (index >= MAC_LOCATION_SETTINGS_URLS.length) {
        return Promise.resolve(false);
    }
    return new Promise((resolve) => {
        UIApplication.sharedApplication.openURLOptionsCompletionHandler(NSURL.URLWithString(MAC_LOCATION_SETTINGS_URLS[index]), null, (success) => {
            resolve(success);
        });
    }).then((opened: boolean) => opened || openMacSettingsUrl(index + 1));
}

/** The location pane on a Mac (Catalyst), the app's own settings page elsewhere. */
function openLocationSettings(): Promise<boolean> {
    if (__CATALYST__) {
        return openMacSettingsUrl(0).then((opened) => opened || geolocation.openGPSSettings());
    }
    return geolocation.openGPSSettings();
}

let geolocation: GPS;

export const desiredAccuracy = __ANDROID__ ? CoreTypes.Accuracy.high : kCLLocationAccuracyBestForNavigation;
export const updateDistance = 0;
export const maximumAge = 3000;
export const timeout = 20000;
/** ms. 0 = as fast as it comes */
export const minimumUpdateTime = 0;
/** ms a gps fix keeps the fused/network ones out: they only fill in before the first fix and after a loss */
const GPS_FIX_PRIORITY_MS = 5000;
export type GeoLocation = GenericGeoLocation<LatLonKeys>;

/** meters: past this the fix is too vague to feed the session accumulators */
const SESSION_MAX_ACCURACY = 30;
/** m/s: below this the GPS considers us stopped, so distance must not grow */
const SESSION_STOPPED_SPEED = 0.3;
/** meters: fallback movement threshold when the fix carries no speed */
const SESSION_MIN_DISTANCE = 2;
/** meters: altimeter noise floor, below which a climb is not counted */
const SESSION_ALTITUDE_THRESHOLD = 3;
/**
 * ms: how long a screen refresh owns the resume/pause events it causes. The eink refresh is fire and
 * forget, so on other devices nothing comes back and the window must close on its own.
 */
const SCREEN_REFRESH_IGNORE_WINDOW = 5000;

export interface Session {
    lastLoc: GeoLocation;
    /** km/h */
    currentSpeed: number;
    /** km/h */
    averageSpeed: number;
    /** meters climbed */
    altitudeGain: number;
    /** meters descended, stored as a positive magnitude */
    altitudeNegative: number;
    /** meters */
    distance: number;
    startTime: Date;
    lastPauseTime: Date;
    endTime: Date;
    pauseDuration: number;
    state: SessionState;
    locs: GeoLocation[];
}

export enum SessionState {
    STOPPED = 'stopped',
    RUNNING = 'running',
    PAUSED = 'paused'
}

/** The state of the session that records its track, none when no session does: what the record buttons show. */
export const recordingState = writable<SessionState | null>(null);

// export type GeoLocation = GeoLocation;

export const SessionStateEvent = 'sessionState';
export const SessionChronoEvent = 'sessionChrono';
export const SessionUpdatedEvent = 'sessionUpdated';
export const GPSStatusChangedEvent = 'status';
export const SessionFirstPositionEvent = 'sessionFirstPosition';
export const UserLocationdEvent = 'userLocation';
/** the `provider` of a fix made up by the dev route simulator */
export const SIMULATED_PROVIDER = 'simulated';

interface GPSEvent extends EventData {
    data?: any;
}

export interface SessionEventData extends GPSEvent {
    data: Session;
}

export interface UserLocationdEventData extends GPSEvent {
    location?: GeoLocation;
    error?: Error;
}

export interface SessionChronoEventData extends GPSEvent {
    data: number;
}

const TAG = '[GeoHandler]';

export class GeoHandler extends Handler {
    watchId;
    /** android: a second, fast but coarse watch (fused, else network) that fills in while the gps has no fix */
    private quickWatchId;
    private lastGpsFixTime = 0;
    // a fresh watch replays the last known fix: not news, else a screen refresh loops on it.
    // Consumed by whoever reads the first fix after a restart.
    watchJustRestarted = false;
    /** incremented by every start/stop, so a startWatch that resolves late can tell it is obsolete */
    private watchGeneration = 0;
    currentWatcher: Function;
    _isIOSBackgroundMode = false;
    _deferringUpdates = false;
    onUpdatedSession: Function;
    currentSession: Session;
    sessionState: SessionState = SessionState.STOPPED;
    lastLoc: GeoLocation;
    lastAlt: number;

    sessionsHistory: Session[] = JSON.parse(ApplicationSettings.getString('sessionsHistory', '[]'));
    started = false;

    wasWatchingBeforePause = false;
    get stopGpsBackground() {
        return ApplicationSettings.getBoolean('stop_gps_background', true);
    }
    /** whether the running session keeps the fixes of its track: a ride is made of them */
    recordTrack = false;
    gpsEnabled = true;

    constructor(service: BgServiceCommon) {
        super(service);
        if (!geolocation) {
            geolocation = new GPS();
        }
    }

    // fixes needed with the screen off: never drop the foreground service, android 14 refuses to
    // restart a location one from the background
    private get needsBackgroundLocation() {
        return navigationService.isNavigating || !!this.currentSession;
    }

    private ignoreResumePauseUntil = 0;
    private get shouldIgnoreResumePause() {
        return Date.now() < this.ignoreResumePauseUntil;
    }
    ignoreNextResumePause() {
        this.ignoreResumePauseUntil = Date.now() + SCREEN_REFRESH_IGNORE_WINDOW;
    }
    onAppResume(args: ApplicationEventData) {
        if (this.shouldIgnoreResumePause) {
            return;
        }
        if (__IOS__) {
            // read back by startWatch to decide on the background location options
            this._isIOSBackgroundMode = false;
        }
        DEV_LOG && console.log('onAppResume', !!this.currentSession, this.isWatching(), this.wasWatchingBeforePause, this.needsBackgroundLocation);

        if (this.needsBackgroundLocation) {
            // back to the foreground rate (and ios options): both only apply on a fresh watch.
            // Keep the notification: dropping it makes the next screen lock unrecoverable
            if (__IOS__ || navigationService.isNavigating) {
                this.restartWatch();
            }
            return;
        }

        if (this.wasWatchingBeforePause) {
            this.startWatch();
            this.wasWatchingBeforePause = false;
        } else if (this.isWatching()) {
            if (__ANDROID__) {
                const backgroundUpdateTime = ApplicationSettings.getNumber('gps_background_update_minTime', minimumUpdateTime);
                const updateTime = ApplicationSettings.getNumber('gps_update_minTime', minimumUpdateTime);
                if (backgroundUpdateTime !== updateTime) {
                    this.restartWatch();
                }
                (this.service.bgService as WeakRef<AndroidBgService>).get().removeForeground();
            }
        }
    }
    onAppPause(args: ApplicationEventData) {
        if (this.shouldIgnoreResumePause) {
            return;
        }
        if (__IOS__) {
            // read back by startWatch to decide on the background location options
            this._isIOSBackgroundMode = true;
        }
        DEV_LOG && console.log('onAppPause', !!this.currentSession, this.isWatching(), this.stopGpsBackground, this.needsBackgroundLocation);

        if (this.needsBackgroundLocation) {
            // keep watching, only slower: a fresh watch applies the background cadence (and ios
            // options). Don't touch the foreground service here: it was started while visible
            if (__IOS__ || navigationService.isNavigating) {
                this.restartWatch();
            }
            return;
        }

        if (this.isWatching()) {
            if (this.stopGpsBackground) {
                this.wasWatchingBeforePause = true;
                this.stopWatch();
            } else {
                if (__ANDROID__) {
                    const backgroundUpdateTime = ApplicationSettings.getNumber('gps_background_update_minTime', minimumUpdateTime);
                    const updateTime = ApplicationSettings.getNumber('gps_update_minTime', minimumUpdateTime);
                    DEV_LOG && console.log('pause background gps', updateTime, backgroundUpdateTime);
                    if (backgroundUpdateTime !== updateTime) {
                        // this.restartWatch({
                        //     minimumUpdateTime: backgroundUpdateTime
                        // });
                    }
                    (this.service.bgService as WeakRef<AndroidBgService>).get().showForeground(true);
                }
            }
        }
    }

    async stop() {
        if (!this.started) {
            return;
        }
        this.started = false;
        geolocation.off(GPS.gps_status_event, this.onGPSStateChange, this);
        Application.off(Application.backgroundEvent, this.onAppPause, this);
        Application.off(Application.foregroundEvent, this.onAppResume, this);

        if (this.currentSession && this.currentSession.state !== SessionState.STOPPED && this.currentSession.distance > 0) {
            this.pauseSession();
            // the fixes of a long ride are megabytes, which do not belong in a setting
            ApplicationSettings.setString('pausedSession', JSON.stringify({ ...this.currentSession, locs: [] }));
            this.currentSession = null; // to prevent storing in history
        }
        this.stopSession();
    }
    async start() {
        if (this.started) {
            return;
        }
        this.currentSession = JSON.parse(ApplicationSettings.getString('pausedSession', null));
        // taken once: it stays paused in memory, and is not found again by a start that follows a clean exit
        ApplicationSettings.remove('pausedSession');
        if (this.currentSession) {
            this.currentSession.startTime = new Date(this.currentSession.startTime);
            this.currentSession.lastPauseTime = new Date(this.currentSession.lastPauseTime);
            this.sessionState = SessionState.PAUSED;
            this.restoredSession = true;
            this.onUpdateSessionChrono();
        }
        DEV_LOG && console.log(TAG, 'start');
        this.started = true;
        geolocation.on(GPS.gps_status_event, this.onGPSStateChange, this);
        Application.on(Application.backgroundEvent, this.onAppPause, this);
        Application.on(Application.foregroundEvent, this.onAppResume, this);

        const permCheck = await check('location');
        // set to true if not allowed yet for the UI
        this.gpsEnabled = permCheck[0] !== 'authorized' || geolocation.isEnabled();
    }

    onGPSStateChange(e: GPSEvent) {
        DEV_LOG && console.log('GPS state change', e.data);
        const enabled = (this.gpsEnabled = e.data.enabled);
        if (!enabled) {
            const ended = this.stopSession();
            // a navigation ends its own session when it stops: a recording of the position has nobody else to save it
            if (ended?.locs.length && !navigationService.isNavigating) {
                this.takeEndedSession();
                navigationFinishedRide.set({ session: ended });
            }
        }
        this.notify({
            eventName: GPSStatusChangedEvent,
            object: this,
            data: e.data
        });
    }

    askToEnableIfNotEnabled() {
        if (geolocation.isEnabled()) {
            return Promise.resolve(true);
        } else {
            return confirm({
                message: lc('gps_not_enabled'),
                okButtonText: lc('settings'),
                cancelButtonText: lc('cancel')
            }).then((result) => {
                if (!!result) {
                    return openLocationSettings();
                }
                return Promise.reject();
            });
        }
    }
    async authorizeLocation() {
        const result = await request('location');
        if (!isPermResultAuthorized(result)) {
            throw new Error(`${lc('missing_location_permission')} (${String(result)})`);
        }
        this.gpsEnabled = geolocation.isEnabled();
        return result;
    }
    async checkEnabledAndAuthorized(always = false) {
        try {
            await this.authorizeLocation();
            await this.askToEnableIfNotEnabled();
        } catch (err) {
            if (err && /denied|restricted/i.test(err.message)) {
                confirm({
                    message: lc('gps_not_authorized'),
                    okButtonText: lc('settings'),
                    cancelButtonText: lc('cancel')
                }).then((result) => {
                    if (result) {
                        openLocationSettings().catch(() => {});
                    }
                });
                return Promise.reject();
            } else {
                return Promise.reject(err);
            }
        }
    }

    enableLocation() {
        return this.checkEnabledAndAuthorized();
    }

    isBatteryOptimized(context: android.content.Context) {
        const pwrm = context.getSystemService(android.content.Context.POWER_SERVICE) as android.os.PowerManager;
        const name = context.getPackageName();
        if (SDK_VERSION >= 23) {
            return !pwrm.isIgnoringBatteryOptimizations(name);
        }
        return false;
    }
    checkBattery() {
        if (__IOS__) {
            return Promise.resolve();
        }
        const activity = Application.android.startActivity;
        if (this.isBatteryOptimized(activity) && android.os.Build.VERSION.SDK_INT >= 22) {
            return new Promise<void>((resolve, reject) => {
                const REQUEST_CODE = 6645;
                const onActivityResultHandler = (data: AndroidActivityResultEventData) => {
                    if (data.requestCode === REQUEST_CODE) {
                        Application.android.off(AndroidApplication.activityResultEvent, onActivityResultHandler);
                        resolve();
                    }
                };
                Application.android.on(AndroidApplication.activityResultEvent, onActivityResultHandler);
                const intent = new android.content.Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                intent.setData(android.net.Uri.parse('package:' + activity.getPackageName()));
                activity.startActivityForResult(intent, REQUEST_CODE);
            });
        }
        return Promise.resolve();
    }
    getLastKnownLocation(): GeoLocation {
        return geolocation?.getLastKnownLocation<LatLonKeys>();
    }

    async getLocation(options?) {
        try {
            const r = await geolocation.getCurrentLocation<LatLonKeys>({
                // provider: 'gps',
                minimumUpdateTime,
                desiredAccuracy,
                timeout,
                skipPermissionCheck: true,
                onDeferred: this.onDeferred,
                ...options
            });
            this.notify({
                eventName: UserLocationdEvent,
                object: this,
                location: r
            } as UserLocationdEventData);
            return r;
        } catch (err) {
            this.notify({
                eventName: UserLocationdEvent,
                object: this,
                error: err
            } as UserLocationdEventData);
            return Promise.reject(err);
        }
    }

    @bind
    onDeferred() {
        this._deferringUpdates = false;
    }
    /** set by the dev route simulator: the receiver's fixes are dropped while it feeds its own */
    simulating = false;
    @bind
    onLocation(loc: GeoLocation, manager?: any) {
        // if (DEV_LOG) {
        //     console.log('onLocation', JSON.stringify(loc));
        // }
        if (this.simulating && loc?.provider !== SIMULATED_PROVIDER) {
            DEV_LOG && console.log('[GeoHandler] simulating: dropped a fix of', loc?.provider, loc?.lat, loc?.lon);
            return;
        }
        if (loc?.provider === 'gps') {
            this.lastGpsFixTime = Date.now();
        } else if (this.quickWatchId && loc?.provider !== SIMULATED_PROVIDER && Date.now() - this.lastGpsFixTime < GPS_FIX_PRIORITY_MS) {
            return;
        }
        if (loc) {
            this.currentWatcher && this.currentWatcher(null, loc);
            // a navigation feeds its own session, once it has measured the fix against its route
            if (this.currentSession && !navigationService.isNavigating) {
                this.updateSessionWithLoc(loc);
            }
            this.notify({
                eventName: UserLocationdEvent,
                object: this,
                location: loc
            } as UserLocationdEventData);
        }
        if (manager && this._isIOSBackgroundMode && !this._deferringUpdates) {
            this._deferringUpdates = true;
            manager.allowDeferredLocationUpdatesUntilTraveledTimeout(0, 10);
        }
    }
    @bind
    onLocationError(err: Error) {
        DEV_LOG && console.log(' location error: ', err);
        this.currentWatcher && this.currentWatcher(err);
    }

    public get appInBackground() {
        return getBGServiceInstance().appInBackground;
    }
    async startWatch(opts?: Partial<GeolocationOptions>) {
        // a second watch would leak the first one: only the last id is kept, so the previous
        // registration keeps feeding locations with nothing left to clear it with
        if (this.watchId) {
            DEV_LOG && console.log('startWatch: replacing the running watch', this.watchId);
            this.stopWatch();
        }
        const options: GeolocationOptions = {
            // Criteria picks `fused`, which can be a coarse microG one that never turns the GNSS on
            provider: __ANDROID__ && getAndroidLocationManager().isProviderEnabled(android.location.LocationManager.GPS_PROVIDER) ? 'gps' : undefined,
            updateDistance: ApplicationSettings.getNumber('gps_update_distance', updateDistance),
            minimumUpdateTime: ApplicationSettings.getNumber('gps_update_minTime', minimumUpdateTime),
            desiredAccuracy: ApplicationSettings.getNumber('gps_desired_accuracy', desiredAccuracy),
            onDeferred: this.onDeferred,
            nmeaAltitude: true,
            skipPermissionCheck: true,
            ...opts,
            ...navigationService.getWatchOptions()
        };
        DEV_LOG && console.log('startWatch', JSON.stringify(options));

        if (__IOS__) {
            geolocation.iosChangeLocManager.showsBackgroundLocationIndicator = true;
            if (this._isIOSBackgroundMode) {
                options.pausesLocationUpdatesAutomatically = false;
                options.allowsBackgroundLocationUpdates = ApplicationSettings.getBoolean('gps_ios_allow_background', true);
            } else {
                options.pausesLocationUpdatesAutomatically = ApplicationSettings.getBoolean('gps_ios_auto_pause_updates', true);
                options.allowsBackgroundLocationUpdates = ApplicationSettings.getBoolean('gps_ios_allow_background', true);
            }
            options.activityType = ApplicationSettings.getNumber('gps_ios_activitytype', CLActivityType.Other);
        }

        const generation = ++this.watchGeneration;
        const watchId = await geolocation.watchLocation(this.onLocation, this.onLocationError, options);
        if (generation !== this.watchGeneration) {
            // a stopWatch/startWatch landed meanwhile: assigning now would resurrect an unstoppable watch
            DEV_LOG && console.log('startWatch: obsolete before it started, clearing', watchId);
            geolocation.clearWatch(watchId);
            return;
        }
        this.watchId = watchId;
        this.watchJustRestarted = true;
        if (__ANDROID__ && options.provider === 'gps') {
            await this.startQuickWatch(options, generation);
        }
    }
    /** a failure here must not reach onLocationError, which stops the whole watch */
    private async startQuickWatch(options: GeolocationOptions, generation: number) {
        try {
            const quickWatchId = await geolocation.watchLocation(this.onLocation, (err) => DEV_LOG && console.log('quick watch error', err), {
                ...options,
                // `fused` only exists from android 12
                provider: SDK_VERSION >= 31 ? 'fused' : 'network',
                nmeaAltitude: false
            });
            if (generation !== this.watchGeneration) {
                geolocation.clearWatch(quickWatchId);
                return;
            }
            this.quickWatchId = quickWatchId;
        } catch (error) {
            DEV_LOG && console.log('startQuickWatch failed, gps only', error);
        }
    }
    IOS_ACCURACIES = __IOS__
        ? {
              [kCLLocationAccuracyBestForNavigation]: lc('best_for_navigation'),
              [kCLLocationAccuracyBest]: lc('best'),
              [kCLLocationAccuracyNearestTenMeters]: '10m',
              [kCLLocationAccuracyHundredMeters]: '100m',
              [kCLLocationAccuracyKilometer]: '1km',
              [kCLLocationAccuracyThreeKilometers]: '3km',
              [kCLLocationAccuracyReduced]: lc('reduced')
          }
        : undefined;
    getWatchSettings() {
        const options = {
            stop_gps_background: {
                title: lc('stop_gps_background'),
                description: lc('stop_gps_background_desc'),
                value: this.stopGpsBackground,
                type: 'switch'
            },
            gps_update_distance: {
                title: lc('gps_update_distance'),
                description: lc('gps_update_distance_desc'),
                value: () => ApplicationSettings.getNumber('gps_update_distance', updateDistance),
                default: updateDistance,
                type: 'slider',
                min: 0,
                max: 500,
                step: 5,
                formatter: formatDistance
            },
            gps_desired_accuracy: {
                title: lc('gps_desired_accuracy'),
                description: lc('gps_desired_accuracy_desc'),
                default: desiredAccuracy,
                value: () => ApplicationSettings.getNumber('gps_desired_accuracy', desiredAccuracy),
                formatter: __ANDROID__ ? formatDistance : (k) => this.IOS_ACCURACIES[k],
                // android takes any distance, ios only the handful of constants listed above
                type: __ANDROID__ ? 'slider' : undefined,
                min: __ANDROID__ ? 0 : undefined,
                max: __ANDROID__ ? 100 : undefined,
                step: __ANDROID__ ? 5 : undefined,
                values: __IOS__
                    ? Object.keys(this.IOS_ACCURACIES)
                          .map((k) => ({
                              value: parseFloat(k),
                              title: this.IOS_ACCURACIES[k]
                          }))
                          .sort((a, b) => a.value - b.value)
                    : undefined
            }
        };
        if (__IOS__) {
        } else {
            Object.assign(options, {
                gps_update_minTime: {
                    title: lc('gps_update_minTime'),
                    description: lc('gps_update_minTime_desc'),
                    default: minimumUpdateTime,
                    value: () => ApplicationSettings.getNumber('gps_update_minTime', minimumUpdateTime),
                    formatter: (ms) => formatDuration(ms / 1000),
                    type: 'slider',
                    min: 0,
                    max: 300000,
                    step: 1000
                },
                gps_background_update_minTime: {
                    title: lc('gps_background_update_minTime'),
                    description: lc('gps_background_update_minTime_desc'),
                    default: minimumUpdateTime,
                    value: () => ApplicationSettings.getNumber('gps_background_update_minTime', minimumUpdateTime),
                    formatter: (ms) => formatDuration(ms / 1000),
                    type: 'slider',
                    min: 0,
                    max: 300000,
                    step: 1000
                }
            });
        }
        return options;
    }

    stopWatch() {
        DEV_LOG && console.log('stopWatch', this.watchId);
        // bumped even with no watchId: several callers do not await startWatch, so one may still be in
        // flight and this is what tells it to throw its watch away rather than install it
        this.watchGeneration++;
        if (this.quickWatchId) {
            geolocation.clearWatch(this.quickWatchId);
            this.quickWatchId = null;
        }
        this.lastGpsFixTime = 0;
        if (this.watchId) {
            // navigation restarts the watch on cadence changes: keep the foreground service, android 14
            // won't restart a location one from the background
            if (__ANDROID__ && !this.needsBackgroundLocation) {
                (this.service.bgService as WeakRef<AndroidBgService>)?.get()?.removeForeground();
            }
            geolocation.clearWatch(this.watchId);
            this.watchId = null;
            this.currentWatcher = null;
        }
    }

    /**
     * Must be called while the app is still in the foreground: android 14 only lets a location
     * foreground service start from an eligible state, which the background is not.
     */
    showForegroundNotification() {
        // bgService is null until the android service has bound, and dereferencing it would throw
        // from inside navigation start/stop, leaving the gps running
        if (__ANDROID__) {
            (this.service.bgService as WeakRef<AndroidBgService>)?.get()?.showForeground(true);
        }
    }
    hideForegroundNotification() {
        if (__ANDROID__) {
            (this.service.bgService as WeakRef<AndroidBgService>)?.get()?.removeForeground();
        }
    }

    isWatching() {
        return !!this.watchId;
    }

    async restartWatch(opts?) {
        if (!this.isWatching()) {
            return;
        }
        this.stopWatch();
        await this.startWatch(opts);
    }

    getDistance(loc1, loc2) {
        return Math.round(geolocation.distance(loc1, loc2) * 1000) / 1000;
    }
    updateSessionWithLoc(loc: GeoLocation) {
        const session = this.currentSession;
        if (!session || this.sessionState !== SessionState.RUNNING) {
            return;
        }
        if (this.lastLoc === null && loc) {
            this.notify({
                eventName: SessionFirstPositionEvent,
                object: this,
                data: loc
            } as GPSEvent);
        }
        const previousLoc = this.lastLoc;
        this.lastLoc = loc;
        session.lastLoc = loc;

        // a fix we cannot trust would only add noise to every accumulator below
        const accuracy = loc.horizontalAccuracy ?? 0;
        if (previousLoc && accuracy <= SESSION_MAX_ACCURACY) {
            const delta = this.getDistance(previousLoc, loc);
            // GPS speed is doppler derived, so it tells us whether we are moving far more reliably than
            // differencing two positions does. Only fall back to the distance when we have no speed.
            const moving = loc.speed >= 0 ? loc.speed > SESSION_STOPPED_SPEED : delta > SESSION_MIN_DISTANCE;
            if (moving) {
                session.distance += delta;
            }
        }

        const altitude = loc.altitude;
        if (altitude !== undefined && altitude !== null && !isNaN(altitude)) {
            if (this.lastAlt === undefined || this.lastAlt === null) {
                this.lastAlt = altitude;
            } else {
                const deltaAltitude = altitude - this.lastAlt;
                // only commit a climb once it clears the altimeter noise, else a flat road accumulates gain
                if (Math.abs(deltaAltitude) >= SESSION_ALTITUDE_THRESHOLD) {
                    if (deltaAltitude > 0) {
                        session.altitudeGain += deltaAltitude;
                    } else {
                        session.altitudeNegative -= deltaAltitude;
                    }
                    this.lastAlt = altitude;
                }
            }
        }

        session.currentSpeed = loc.speed >= 0 ? loc.speed * 3.6 : 0;
        const elapsed = Date.now() - session.startTime.valueOf() - session.pauseDuration;
        if (elapsed > 0) {
            session.averageSpeed = Math.round((session.distance / elapsed) * 3600);
        }

        if (this.recordTrack) {
            const { android, ios, ...dataToStore } = loc;
            session.locs.push(dataToStore);
        }
        this.notify({
            eventName: SessionUpdatedEvent,
            object: this,
            data: session
        } as SessionEventData);
        if (this.onUpdatedSession) {
            this.onUpdatedSession(session);
        }
    }

    async askForSessionPerms() {
        await this.enableLocation();
        await this.checkBattery();
    }
    waitingForLocation() {
        return this.currentSession && this.currentSession.lastLoc === null;
    }
    /** @param recordTrack keep the fixes, for the ride the session is */
    startSession(onUpdate?: Function, { recordTrack = false } = {}) {
        // remove('pausedSession');
        if (this.currentSession) {
            return Promise.reject('already_running');
        }
        return this.enableLocation().then((r) => {
            this.endedSession = undefined;
            this.restoredSession = false;
            this.recordTrack = recordTrack;
            this.currentSession = {
                lastLoc: null,
                state: SessionState.RUNNING,
                averageSpeed: 0,
                currentSpeed: 0,
                distance: 0,
                altitudeGain: 0,
                altitudeNegative: 0,
                startTime: new Date(),
                lastPauseTime: null,
                endTime: null,
                pauseDuration: 0,
                locs: []
            };
            // /* DEV-START */
            // this.currentSession.currentSpeed = 1.1;
            // this.currentSession.distance = 978;
            // this.currentSession.averageSpeed = 13.43;
            // this.currentSession.altitudeGain = 1345;
            /* DEV-END */

            // this.lastSpeeds = [];
            this.onUpdatedSession = onUpdate;
            // a session needs a watch, not its own watch: restarting one that is already running would
            // throw away the cadence whoever started it asked for, navigation in particular
            if (!this.isWatching()) {
                this.startWatch();
            }
            this.setSessionState(SessionState.RUNNING);
            this.startChronoTimer();
            return this.currentSession;
        });
    }
    isSessionRunning() {
        return !!this.currentSession;
    }
    /** Starts or stops keeping the fixes of the running session: its stats go on, what is kept so far stays. */
    setRecordTrack(record: boolean) {
        if (!this.currentSession) {
            return;
        }
        this.recordTrack = record;
        recordingState.set(record && this.sessionState !== SessionState.STOPPED ? this.sessionState : null);
    }
    getCurrentSession() {
        return this.currentSession;
    }
    getSessionsHistory() {
        return this.sessionsHistory;
    }
    setSessionState(state: SessionState) {
        this.sessionState = this.currentSession.state = state;
        recordingState.set(this.recordTrack && state !== SessionState.STOPPED ? state : null);
        this.notify({
            eventName: SessionStateEvent,
            object: this,
            data: this.currentSession
        } as SessionEventData);
    }

    prepareSessionForStoring(session: Session) {
        delete session.lastLoc;
        session.endTime = new Date();
        if (session.lastPauseTime) {
            session.pauseDuration += session.endTime.valueOf() - session.lastPauseTime.valueOf();
            session.lastPauseTime = null;
        }
        session.averageSpeed = Math.round((session.distance / (session.endTime.valueOf() - session.startTime.valueOf() - session.pauseDuration)) * 3600);
    }
    /** The session `start` restored from a paused one the app was killed with: nobody is running it. */
    private restoredSession = false;
    /**
     * Drops the session restored paused after the app was killed, if that is the one there is: a navigation that starts would otherwise take
     * it for its own and never record into it. The watch and the history are left alone, and a session someone is running stays.
     */
    discardRestoredSession() {
        if (this.restoredSession) {
            this.restoredSession = false;
            this.currentSession = null;
            this.onUpdatedSession = null;
            this.sessionState = SessionState.STOPPED;
            this.stopChronoTimer();
        }
    }
    /** The last session that ended and was not taken: it can end on its own (the gps was turned off), with nobody to hand it to. */
    private endedSession: Session | undefined;
    takeEndedSession() {
        const ended = this.endedSession;
        this.endedSession = undefined;
        return ended;
    }
    /**
     * The session as it ended, with its fixes when the track is recorded; none when there was no session, or it neither moved nor recorded.
     * @param keepWatching leave the gps running, for a session started while following the position
     */
    stopSession(keepWatching = false): Session | undefined {
        let ended: Session;
        if (this.currentSession) {
            // remove('pausedSession');
            if (!keepWatching) {
                this.stopWatch();
            }

            // a recording that never moved is still handed over: the ride says why it is not kept
            if (this.currentSession.distance > 0 || this.currentSession.locs.length) {
                this.prepareSessionForStoring(this.currentSession);
                ended = this.endedSession = this.currentSession;
                if (ended.distance > 0) {
                    // the fixes of a long ride are megabytes, which do not belong in a setting: the track is saved as a ride
                    this.sessionsHistory.push({ ...ended, locs: [] });
                    ApplicationSettings.setString('sessionsHistory', JSON.stringify(this.sessionsHistory));
                }
            }
            this.setSessionState(SessionState.STOPPED);
            this.recordTrack = false;

            this.currentSession = null;
            this.onUpdatedSession = null;
        }
        this.stopChronoTimer();
        return ended;
    }
    pauseSession() {
        if (this.currentSession && this.sessionState !== SessionState.PAUSED) {
            this.currentSession.lastPauseTime = new Date();
            this.setSessionState(SessionState.PAUSED);
            this.lastLoc = null;
            this.stopWatch();
        }
        this.stopChronoTimer();
    }
    resumeSession() {
        if (this.currentSession && this.sessionState === SessionState.PAUSED) {
            this.currentSession.pauseDuration += Date.now() - this.currentSession.lastPauseTime.valueOf();
            this.currentSession.lastPauseTime = null;
            this.startWatch();
            this.setSessionState(SessionState.RUNNING);
        }
        this.startChronoTimer();
    }
    isSessionPaused() {
        return this.currentSession && this.sessionState === SessionState.PAUSED;
    }

    getCurrentSessionChrono() {
        if (this.currentSession) {
            if (this.currentSession.state === SessionState.PAUSED) {
                return this.currentSession.lastPauseTime.valueOf() - this.currentSession.startTime.valueOf() - this.currentSession.pauseDuration;
            }
            return Date.now() - this.currentSession.startTime.valueOf() - this.currentSession.pauseDuration;
        }
        return 0;
    }
    onUpdateSessionChrono() {
        this.notify({
            eventName: SessionChronoEvent,
            object: this,
            data: this.getCurrentSessionChrono()
        } as SessionChronoEventData);
    }
    private sessionChronoTimer;
    private startChronoTimer() {
        if (!this.sessionChronoTimer) {
            this.sessionChronoTimer = setInterval(() => {
                this.onUpdateSessionChrono();
            }, 1000);
            this.onUpdateSessionChrono();
        }
    }
    private stopChronoTimer() {
        if (this.sessionChronoTimer) {
            clearInterval(this.sessionChronoTimer);
            this.sessionChronoTimer = null;
        }
    }
}

let androidLocationManager: android.location.LocationManager;

declare class IGPSStatusCallback extends android.location.GnssStatus.Callback {
    constructor(listener);
}
let GPSStatusCallback: typeof IGPSStatusCallback;

function getAndroidLocationManager(): android.location.LocationManager {
    if (!androidLocationManager) {
        androidLocationManager = Utils.android.getApplicationContext().getSystemService(android.content.Context.LOCATION_SERVICE) as android.location.LocationManager;
    }
    return androidLocationManager;
}

function initGPSStatusCallback() {
    if (!GPSStatusCallback) {
        @NativeClass
        class GPSStatusCallbackImpl extends android.location.GnssStatus.Callback {
            constructor(private listener: (sats) => void) {
                super();
                return global.__native(this);
            }
            onSatelliteStatusChanged(status: android.location.GnssStatus) {
                const count = status.getSatelliteCount();
                const sats = [];
                for (let index = 0; index < count; index++) {
                    const cid = status.getConstellationType(index);
                    let svid = status.getSvid(index);
                    // console.log('cid', cid, svid);
                    if (cid === 3) svid += 65;
                    if (cid === 5) svid += 200;
                    if (cid === 6) svid += 300;
                    sats.push({
                        constellationType: status.getConstellationType(index),
                        azimuth: status.getAzimuthDegrees(index),
                        elevation: status.getElevationDegrees(index),
                        snr: status.getCn0DbHz(index),
                        usedInFix: status.usedInFix(index),
                        nmeaID: svid
                    });
                }
                this.listener(sats);
            }
        }
        GPSStatusCallback = GPSStatusCallbackImpl as any;
    }
    return GPSStatusCallback;
}

let satlistener;
export function listenForGpsStatus(listener) {
    const locationManager = getAndroidLocationManager();
    if (SDK_VERSION > 24) {
        initGPSStatusCallback();
        satlistener = new GPSStatusCallback(listener);
        locationManager.registerGnssStatusCallback(satlistener);
    } else {
        satlistener = new android.location.GpsStatus.Listener({
            onGpsStatusChanged(s) {
                const status = locationManager.getGpsStatus(null);
                const sats = status.getSatellites();
                const res = [];
                const it = sats.iterator();
                while (it.hasNext()) {
                    const sat = it.next();
                    const nmeaID = sat.getPrn();
                    let constellationType = 0;
                    if (nmeaID <= 32) {
                        constellationType = 1; // GPS
                    } else if (nmeaID <= 54) {
                        constellationType = 2; // SBAS
                    } else if (nmeaID <= 64) {
                        // most likely an extended SBAS range, display the lower range, too
                        constellationType = 2; // SBAS
                    } else if (nmeaID <= 96) {
                        constellationType = 3; // GLONASS
                    } else if (nmeaID <= 192) {
                    } else if (nmeaID <= 200) {
                        constellationType = 4; // QZSS
                    } else if (nmeaID <= 235) {
                        constellationType = 5; // Beidou
                    } else if (nmeaID <= 300) {
                    } else if (nmeaID <= 336) {
                        constellationType = 6; // Galileo
                    }
                    res.push({
                        azimuth: sat.getAzimuth(),
                        elevation: sat.getElevation(),
                        snr: sat.getSnr(),
                        nmeaID,
                        constellationType,
                        usedInFix: sat.usedInFix()
                    });
                }
                listener(res);
            }
        });
        locationManager.addGpsStatusListener(satlistener);
    }
}
export function stopListenForGpsStatus() {
    if (satlistener) {
        const locationManager = getAndroidLocationManager();
        if (SDK_VERSION > 24) {
            locationManager.unregisterGnssStatusCallback(satlistener);
        } else {
            locationManager.removeGpsStatusListener(satlistener);
        }
        satlistener = null;
    }
}
