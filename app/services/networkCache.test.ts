import { beforeEach, describe, expect, it, vi } from 'vitest';

const settings = vi.hoisted(() => ({ values: {} as Record<string, number> }));
vi.mock('@nativescript-community/https', () => ({}));
vi.mock('@nativescript/core', () => ({
    ApplicationSettings: { getNumber: (key: string, fallback: number) => settings.values[key] ?? fallback },
    Screen: { mainScreen: { heightDIPs: 0 } }
}));

import { DEFAULT_NETWORK_CACHE_MAX_AGE, SETTINGS_NETWORK_CACHE_MAX_AGE } from '~/utils/constants';
import { getNetworkCacheMaxAge } from '~/services/networkCache';

beforeEach(() => {
    settings.values = {};
});

describe('getNetworkCacheMaxAge', () => {
    it('defaults to 2 months', () => {
        expect(getNetworkCacheMaxAge()).toBe(DEFAULT_NETWORK_CACHE_MAX_AGE);
        expect(DEFAULT_NETWORK_CACHE_MAX_AGE).toBe(60 * 24 * 60 * 60);
    });

    it('reads the setting at each call', () => {
        settings.values[SETTINGS_NETWORK_CACHE_MAX_AGE] = 7 * 24 * 60 * 60;
        expect(getNetworkCacheMaxAge()).toBe(604800);
        settings.values[SETTINGS_NETWORK_CACHE_MAX_AGE] = 180 * 24 * 60 * 60;
        expect(getNetworkCacheMaxAge()).toBe(15552000);
    });

    it('ignores a value that is not a duration', () => {
        settings.values[SETTINGS_NETWORK_CACHE_MAX_AGE] = 0;
        expect(getNetworkCacheMaxAge()).toBe(DEFAULT_NETWORK_CACHE_MAX_AGE);
        settings.values[SETTINGS_NETWORK_CACHE_MAX_AGE] = -5;
        expect(getNetworkCacheMaxAge()).toBe(DEFAULT_NETWORK_CACHE_MAX_AGE);
    });
});
