import { GeoHandler } from '~/handlers/GeoHandler';

export const DEFAULT_SCREEN_REFRESH_DELAY = 100;
export const DEFAULT_HIBREAK_REFRESH_DELAY = 4000;

export function isHibreakAvailable() {
    return false;
}

export function isHibreakRefreshEnabled() {
    return false;
}

/** iOS gives apps no way to turn the screen on, so this is a no-op. See screen.android.ts. */
export function requestScreenRefresh(geoHandler: GeoHandler, delay?: number): boolean {
    return false;
}
