import { beforeEach, describe, expect, it, vi } from 'vitest';

const ios = vi.hoisted(() => {
    // 0 unspecified (follow system), 1 light, 2 dark
    const state = { override: 0, system: 1 };
    const window = {
        get overrideUserInterfaceStyle() {
            return state.override;
        },
        set overrideUserInterfaceStyle(value: number) {
            state.override = value;
        }
    };
    vi.stubGlobal('__IOS__', true);
    vi.stubGlobal('__ANDROID__', false);
    vi.stubGlobal('DEV_LOG', false);
    vi.stubGlobal('DEFAULT_THEME', 'auto');
    vi.stubGlobal('UIUserInterfaceStyle', { Unspecified: 0, Light: 1, Dark: 2 });
    vi.stubGlobal('UIScreen', {
        mainScreen: {
            get traitCollection() {
                return { userInterfaceStyle: state.system };
            }
        }
    });
    return { state, window };
});

vi.mock('@akylas/nativescript-app-utils', () => ({ AppUtilsAndroid: {} }));
vi.mock('@nativescript-community/css-theme', () => ({ default: { setMode: vi.fn(), Auto: 'auto', Light: 'light', Dark: 'dark' } }));
vi.mock('@nativescript-community/ui-popover/svelte', () => ({ closePopover: vi.fn() }));
vi.mock('@nativescript/core', () => ({
    Application: {
        on: vi.fn(),
        once: vi.fn(),
        systemAppearanceChangedEvent: 'systemAppearanceChanged',
        launchEvent: 'launch',
        initRootViewEvent: 'initRootView',
        ios: { window: ios.window },
        // like the real one on iOS: read from the root view controller, so the window override shows through
        systemAppearance: () => ((ios.state.override || ios.state.system) === 2 ? 'dark' : 'light')
    },
    ApplicationSettings: {},
    Utils: {}
}));
vi.mock('@nativescript/core/application-settings', () => ({
    getBoolean: (_key: string, fallback: boolean) => fallback,
    getString: (_key: string, fallback: string) => fallback,
    setString: vi.fn()
}));
vi.mock('@nativescript/core/utils', () => ({ SDK_VERSION: 18, supportsGlass: () => false }));
vi.mock('@shared/utils/showError', () => ({ showError: vi.fn() }));
vi.mock('@shared/utils/svelte/ui', () => ({ createGlobalEventListener: vi.fn(), globalObservable: { notify: vi.fn() } }));
vi.mock('~/helpers/locale', () => ({ lc: (key: string) => key }));
vi.mock('~/services/preferences', () => ({ prefs: { on: vi.fn() } }));
vi.mock('~/utils/constants', () => ({ ALERT_OPTION_MAX_HEIGHT: 0, DEFAULT_COLOR_THEME: 'default', SETTINGS_COLOR_THEME: 'color_theme' }));
vi.mock('~/utils/ui', () => ({ confirmRestartApp: vi.fn(), showAlertOptionSelect: vi.fn() }));
vi.mock('~/utils/utils', () => ({ setCustomCssRootClass: vi.fn() }));
const updateThemeColors = vi.hoisted(() => vi.fn());
vi.mock('~/variables', () => ({ updateThemeColors }));

import { forceDarkMode, start, toggleForceDarkMode } from '~/helpers/theme';
import { get } from 'svelte/store';

describe('toggleForceDarkMode on iOS with the auto theme', () => {
    beforeEach(() => {
        ios.state.override = 0;
        ios.state.system = 1;
        updateThemeColors.mockClear();
        start();
    });

    it('goes dark, then back to the system light appearance', () => {
        toggleForceDarkMode();
        expect(get(forceDarkMode)).toBe(true);
        expect(ios.state.override).toBe(2);
        expect(updateThemeColors).toHaveBeenLastCalledWith('dark');

        toggleForceDarkMode();
        expect(get(forceDarkMode)).toBe(false);
        expect(updateThemeColors).toHaveBeenLastCalledWith('light');
        expect(ios.state.override).toBe(0);
    });
});
