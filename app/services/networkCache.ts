import * as https from '@nativescript-community/https';
import { ApplicationSettings } from '@nativescript/core';
import { DEFAULT_NETWORK_CACHE_MAX_AGE, SETTINGS_NETWORK_CACHE_MAX_AGE } from '~/utils/constants';

/** read when a request is made, so a change of the setting applies to the next one */
export function getNetworkCacheMaxAge() {
    const maxAge = ApplicationSettings.getNumber(SETTINGS_NETWORK_CACHE_MAX_AGE, DEFAULT_NETWORK_CACHE_MAX_AGE);
    return maxAge > 0 ? maxAge : DEFAULT_NETWORK_CACHE_MAX_AGE;
}

/** bytes the http disk cache takes */
export function getNetworkCacheSize() {
    return __ANDROID__ ? https.getManager().cache()?.size() ?? 0 : NSURLCache.sharedURLCache.currentDiskUsage;
}

export function clearNetworkCache() {
    https.clearCache();
}
