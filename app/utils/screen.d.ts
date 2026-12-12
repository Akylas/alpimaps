import { GeoHandler } from '~/handlers/GeoHandler';

export const DEFAULT_SCREEN_REFRESH_DELAY: number;
export const DEFAULT_HIBREAK_REFRESH_DELAY: number;

/** Whether the device has a receiver for the HiBreak refresh broadcast: the HiBreak settings are only listed then. */
export function isHibreakAvailable(): boolean;

/** Whether the HiBreak broadcast is the one sent to refresh the screen, rather than the A9's. */
export function isHibreakRefreshEnabled(): boolean;

/**
 * Refreshes the screen on eink devices; no-op on iOS.
 * @returns false when dropped by the throttle.
 */
export function requestScreenRefresh(geoHandler: GeoHandler, delay?: number): boolean;
