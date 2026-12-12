import { ApplicationSettings, Utils } from '@nativescript/core';
import { GeoHandler } from '~/handlers/GeoHandler';

export const DEFAULT_SCREEN_REFRESH_DELAY = 1200;
/** the HiBreak asks for at least 2 s, so the app has time to redraw, and takes at most 60 s */
export const DEFAULT_HIBREAK_REFRESH_DELAY = 4000;
const HIBREAK_REFRESH_ACTION = 'net.dianqk.hibreak.action.REFRESH_SCREEN';

let hibreakAvailable: boolean;
/** Whether something on this device answers the HiBreak refresh broadcast (the manifest `queries` lets us see it). */
export function isHibreakAvailable() {
    if (hibreakAvailable === undefined) {
        const receivers = Utils.android.getApplicationContext().getPackageManager().queryBroadcastReceivers(new android.content.Intent(HIBREAK_REFRESH_ACTION), 0);
        hibreakAvailable = receivers.size() > 0;
    }
    return hibreakAvailable;
}

export function isHibreakRefreshEnabled() {
    return ApplicationSettings.getBoolean('hibreak_screenrefresh', false);
}

/** ms on top of the sleep delay: the screen must be back off before a second refresh means anything. */
const SCREEN_REFRESH_SETTLE = 1000;

let lastRefreshRequest = 0;

/**
 * Eink devices (A9, HiBreak and friends) refresh and turn on the screen on a broadcast: there is no standard API
 * without a WAKE_LOCK. Returns false when throttled.
 */
export function requestScreenRefresh(geoHandler: GeoHandler, delay?: number): boolean {
    const hibreak = isHibreakRefreshEnabled();
    delay ??= hibreak
        ? ApplicationSettings.getNumber('hibreak_screenrefresh_delay', DEFAULT_HIBREAK_REFRESH_DELAY)
        : ApplicationSettings.getNumber('a9_background_location_screenrefresh_delay', DEFAULT_SCREEN_REFRESH_DELAY);
    const now = Date.now();
    // waking the screen produces a resume, a pause and a fresh fix, each of which can ask for another
    // refresh: without this the three of them feed each other for as long as navigation runs
    const quietTime = delay + SCREEN_REFRESH_SETTLE;
    if (now - lastRefreshRequest < quietTime) {
        DEV_LOG && console.log('[screen]  requestScreenRefresh throttled', now - lastRefreshRequest, 'of', quietTime);
        return false;
    }
    lastRefreshRequest = now;
    const action = hibreak ? HIBREAK_REFRESH_ACTION : ApplicationSettings.getString('refreshAlarmBroadcast', 'com.akylas.A9_REFRESH_SCREEN');
    DEV_LOG && console.log('[screen]  requestScreenRefresh', action, 'delay', delay);
    const broadcastIntent = new android.content.Intent(action);
    if (hibreak) {
        // an int extra, which a JS number does not always resolve to
        broadcastIntent.putExtra('sleep_delay', java.lang.Integer.valueOf(Math.round(delay)));
        broadcastIntent.putExtra('light', ApplicationSettings.getBoolean('hibreak_screenrefresh_light', false));
        broadcastIntent.putExtra('keep_lock', ApplicationSettings.getBoolean('hibreak_screenrefresh_keep_lock', false));
    } else {
        broadcastIntent.putExtra('sleep_delay', delay);
    }
    geoHandler.ignoreNextResumePause();
    Utils.android.getApplicationContext().sendBroadcast(broadcastIntent);
    return true;
}
