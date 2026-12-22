import { AppUtilsAndroid } from '@akylas/nativescript-app-utils';
import { themer } from '@nativescript-community/ui-core';
import { Application, ApplicationSettings, Color, Frame, InitRootViewEventData, Page, Screen, Utils, View } from '@nativescript/core';
import { getCurrentFontScale } from '@nativescript/core/accessibility/font-scale';
import { get, writable } from 'svelte/store';
import { ColorThemes, Themes, getRealTheme, getRealThemeAndUpdateColors, theme } from './helpers/theme';
import { DEFAULT_COLOR_THEME, SETTINGS_COLOR_THEME, SETTINGS_FONTSCALE, SETTINGS_IMPERIAL, SETTINGS_UNITS } from './utils/constants';
import { start as startThemeHelper, useDynamicColors } from '~/helpers/theme';
import { DEFAULT_IMPERIAL_UINTS, DEFAULT_METRIC_UINTS } from './helpers/units';
import { createGlobalEventListener, globalObservable } from '@shared/utils/svelte/ui';
import { prefs } from '~/services/preferences';

export const colors = writable({
    colorPrimary: '',
    colorOnPrimary: '',
    colorPrimaryContainer: '',
    colorOnPrimaryContainer: '',
    colorSecondary: '',
    colorOnSecondary: '',
    colorSecondaryContainer: '',
    colorOnSecondaryContainer: '',
    colorTertiary: '',
    colorOnTertiary: '',
    colorTertiaryContainer: '',
    colorOnTertiaryContainer: '',
    colorError: '',
    colorOnError: '',
    colorErrorContainer: '',
    colorOnErrorContainer: '',
    colorOutline: '',
    colorOutlineVariant: '',
    colorBackground: '',
    colorOnBackground: '',
    colorSurface: '',
    colorOnSurface: '',
    colorSurfaceVariant: '',
    colorOnSurfaceVariant: '',
    colorOnSurfaceVariant2: '',
    colorSurfaceInverse: '',
    colorOnSurfaceInverse: '',
    colorPrimaryInverse: '',
    colorSurfaceContainer: '',
    colorSurfaceBright: '',
    colorSurfaceDim: '',
    colorSurfaceContainerLow: '',
    colorSurfaceContainerLowest: '',
    colorSurfaceContainerHigh: '',
    colorSurfaceContainerHighest: '',
    colorOnSurfaceDisabled: '',
    colorWidgetBackground: '',
    colorPanel: '',
    colorMapControl: '',
    colorSurfaceFill: '',
    colorCanvas: '',
    colorCard: '',
    colorFill: '',
    colorHairline: '',
    colorOutlineSoft: '',
    colorAccentContainer: '',
    colorAccentContainerSolid: '',
    colorSurfaceTint: '',
    popupMenuBackground: ''
});
// the views built before the root view (iOS) can't read the css variables yet: same values as app.common.scss
export const fonts = writable({
    // `mdi-name` icons of the UI are drawn with Phosphor (scripts/icons); `mdiData` is the real Material Design Icons font, for the icons users picked
    mdi: 'Phosphor',
    mdiData: __ANDROID__ ? 'materialdesignicons-webfont' : 'Material Design Icons',
    app: 'alpimaps',
    ph: 'Phosphor',
    phf: 'Phosphor-Fill',
    phx: 'PhosphorExtra'
});
export const windowInset = writable({ top: 0, left: 0, right: 0, bottom: 0, keyboard: 0 });
export const actionBarButtonHeight = writable(__IOS__ ? 50 : 0);
export const actionBarHeight = writable(__IOS__ ? 60 : 0);
export let screenHeightDips = Screen.mainScreen.heightDIPs;
export let screenWidthDips = Screen.mainScreen.widthDIPs;
export const windowSize = writable({ width: screenWidthDips, height: screenHeightDips });
// export const navigationBarHeight = writable(0);

export const fontScale = writable(1);
export const fontScaleMaxed = writable(1);
export const isRTL = writable(false);

const MAXMAX_FONT_SCALE = 3;

function updateSystemFontScale(value) {
    fontScale.set(Math.min(value, MAXMAX_FONT_SCALE));
    fontScaleMaxed.set(Math.min(value, 2));
    globalObservable.notify({ eventName: SETTINGS_FONTSCALE, data: get(fontScale) });
}

export let imperialUnits = ApplicationSettings.getBoolean(SETTINGS_IMPERIAL, false);
export const imperial = writable(imperialUnits);
export const onUnitsChanged = createGlobalEventListener(SETTINGS_UNITS);
export const onFontScaleChanged = createGlobalEventListener(SETTINGS_FONTSCALE);
function getUintSettingsData() {
    const defaultData = imperialUnits ? DEFAULT_IMPERIAL_UINTS : DEFAULT_METRIC_UINTS;
    const unitsSettingsStr = ApplicationSettings.getString(SETTINGS_UNITS);

    const newData = JSON.parse(unitsSettingsStr || JSON.stringify(defaultData));
    Object.keys(defaultData).forEach((k) => {
        if (!newData[k]) {
            newData[k] = defaultData[k];
        }
    });
    // ApplicationSettings.setString(SETTINGS_UNITS, JSON.stringify(newData));
    return newData;
}
export const unitsSettings = getUintSettingsData();
export const unitsSettingsStore = writable(unitsSettings);

function notifyUnits() {
    globalObservable.notify({ eventName: SETTINGS_UNITS, data: unitsSettings });
}

function updateUnits() {
    Object.assign(unitsSettings, getUintSettingsData());
    unitsSettingsStore.set(unitsSettings);
    DEV_LOG && console.log('updateUnits', unitsSettings);
    notifyUnits();
}
prefs.on(`key:${SETTINGS_IMPERIAL}`, () => {
    imperialUnits = ApplicationSettings.getBoolean(SETTINGS_IMPERIAL);
    imperial.set(imperialUnits);
    DEV_LOG && console.log(`key:${SETTINGS_IMPERIAL}`, imperialUnits);
    ApplicationSettings.remove(SETTINGS_UNITS);
    updateUnits();
});
prefs.on(`key:${SETTINGS_UNITS}`, () => {
    DEV_LOG && console.warn(`key:${SETTINGS_UNITS}`, imperialUnits);
    updateUnits();
});

function updateRootCss() {
    let rootView = Application.getRootView();
    if (rootView?.parent) {
        rootView = rootView.parent as any;
    }
    rootView?._onCssStateChange();
    const rootModalViews = rootView?._getRootModalViews();
    rootModalViews?.forEach((rootModalView) => rootModalView._onCssStateChange());
}

if (__ANDROID__) {
    Application.android.on(Application.android.activityCreateEvent, (event) => {
        DEV_LOG && console.log('activityCreateEvent', useDynamicColors);
        AppUtilsAndroid.prepareActivity(event.activity, useDynamicColors);
    });
    Page.on('shownModally', function (event) {
        AppUtilsAndroid.prepareWindow(event.object['_dialogFragment'].getDialog().getWindow());
    });
    Frame.on('shownModally', function (event) {
        AppUtilsAndroid.prepareWindow(event.object['_dialogFragment'].getDialog().getWindow());
    });
}
function getRootViewStyle(rootView?: View) {
    if (!rootView) {
        rootView = Application.getRootView();
        if (rootView?.parent) {
            rootView = rootView.parent as any;
        }
    }
    return rootView?.style;
}
if (__ANDROID__) {
    Application.android.on('dialogOnCreateView', (event) => {
        AppUtilsAndroid.prepareWindow(event.window);
    });
}

let initRootViewCalled = false;
export function onInitRootViewFromEvent() {
    onInitRootView();
}
export function onInitRootView(force = false) {
    if (!force && initRootViewCalled) {
        return;
    }
    if (__ANDROID__) {
        const rootViewStyle = getRootViewStyle();
        const rootView = Application.getRootView();
        if (rootView) {
            // in case the inset was already (android restart activity) set we need to reset it
            windowInset.set({
                top: 0,
                bottom: 0,
                left: 0,
                right: 0,
                keyboard: 0
            });
            AppUtilsAndroid.listenForWindowInsets((inset: [number, number, number, number, number]) => {
                // DEV_LOG && console.log('onApplyWindowInsets', inset[0], inset[1], inset[2], inset[3], inset[4]);
                windowInset.set({
                    top: Utils.layout.toDeviceIndependentPixels(inset[0]),
                    keyboard: Utils.layout.toDeviceIndependentPixels(inset[4]),
                    // bottom: Utils.layout.toDeviceIndependentPixels(Math.max(inset[1], inset[4])),
                    bottom: Utils.layout.toDeviceIndependentPixels(inset[1]),
                    left: Utils.layout.toDeviceIndependentPixels(inset[2]),
                    right: Utils.layout.toDeviceIndependentPixels(inset[3])
                });
            });
        }
        fonts.set({
            mdi: rootViewStyle.getCssVariable('--mdiFontFamily'),
            mdiData: rootViewStyle.getCssVariable('--mdiDataFontFamily'),
            app: rootViewStyle.getCssVariable('--appFontFamily'),
            ph: rootViewStyle.getCssVariable('--phFontFamily'),
            phf: rootViewStyle.getCssVariable('--phFillFontFamily'),
            phx: rootViewStyle.getCssVariable('--phxFontFamily')
        });
        actionBarHeight.set(parseFloat(rootViewStyle.getCssVariable('--actionBarHeight')));
        actionBarButtonHeight.set(parseFloat(rootViewStyle.getCssVariable('--actionBarButtonHeight')));
        const context = Utils.android.getApplicationContext();

        const resources = Utils.android.getApplicationContext().getResources();
        updateSystemFontScale(resources.getConfiguration().fontScale);
        isRTL.set(resources.getConfiguration().getLayoutDirection() === 1);

        let nActionBarHeight = Utils.layout.toDeviceIndependentPixels(AppUtilsAndroid.getDimensionFromInt(context, 16843499 /* actionBarSize */));
        if (nActionBarHeight > 0) {
            actionBarHeight.set(nActionBarHeight);
            rootViewStyle?.setUnscopedCssVariable('--actionBarHeight', nActionBarHeight + '');
        } else {
            nActionBarHeight = parseFloat(rootViewStyle.getCssVariable('--actionBarHeight'));
            actionBarHeight.set(nActionBarHeight);
        }
        const nActionBarButtonHeight = nActionBarHeight - 10;
        actionBarButtonHeight.set(nActionBarButtonHeight);
        rootViewStyle?.setUnscopedCssVariable('--actionBarButtonHeight', nActionBarButtonHeight + '');
        DEV_LOG && console.log('actionBarHeight', nActionBarHeight);
    }

    if (__IOS__) {
        const rootView = Application.getRootView();
        initRootViewCalled = !!rootView;
        const rootViewStyle = rootView?.style;
        DEV_LOG && console.log('initRootView', rootView);
        fonts.set({
            mdi: rootViewStyle.getCssVariable('--mdiFontFamily'),
            mdiData: rootViewStyle.getCssVariable('--mdiDataFontFamily'),
            app: rootViewStyle.getCssVariable('--appFontFamily'),
            ph: rootViewStyle.getCssVariable('--phFontFamily'),
            phf: rootViewStyle.getCssVariable('--phFillFontFamily'),
            phx: rootViewStyle.getCssVariable('--phxFontFamily')
        });
        const currentColors = get(colors);
        Object.keys(currentColors).forEach((c) => {
            currentColors[c] = rootViewStyle.getCssVariable('--' + c);
        });
        colors.set(currentColors);
        updateSystemFontScale(getCurrentFontScale());
        actionBarHeight.set(parseFloat(rootViewStyle.getCssVariable('--actionBarHeight')));
        actionBarButtonHeight.set(parseFloat(rootViewStyle.getCssVariable('--actionBarButtonHeight')));
        updateIOSWindowInset();
        if (__CATALYST__) {
            // the window is resizable
            rootView.on('layoutChanged', () => {
                updateIOSWindowSize();
                updateIOSWindowInset();
            });
        }
    }
    Application.on(Application.fontScaleChangedEvent, (event) => updateSystemFontScale(event.newValue));
    Application.off(Application.initRootViewEvent, onInitRootViewFromEvent);
    startThemeHelper();

    getRealThemeAndUpdateColors();
}

function updateIOSWindowInset() {
    if (__IOS__) {
        // setTimeout(() => {
        const safeAreaInsets = UIApplication.sharedApplication.keyWindow?.safeAreaInsets;
        if (safeAreaInsets) {
            windowInset.set({
                left: Math.round(safeAreaInsets.left),
                top: 0,
                right: Math.round(safeAreaInsets.right),
                bottom: Math.round(safeAreaInsets.bottom) / 100, // this is a trick!
                keyboard: 0
            });
        }
        // }, 0);
    }
}
function updateIOSWindowSize() {
    const bounds = Application.ios.window?.bounds;
    if (!bounds) {
        return;
    }
    const width = Math.round(bounds.size.width);
    const height = Math.round(bounds.size.height);
    if (width !== screenWidthDips || height !== screenHeightDips) {
        screenWidthDips = width;
        screenHeightDips = height;
        windowSize.set({ width, height });
    }
}
function onOrientationChanged() {
    if (__ANDROID__) {
        const rootViewStyle = getRootViewStyle();
        const context = Utils.android.getApplicationContext();

        const nActionBarHeight = Utils.layout.toDeviceIndependentPixels(AppUtilsAndroid.getDimensionFromInt(context, 16843499 /* actionBarSize */));
        if (nActionBarHeight > 0) {
            actionBarHeight.set(nActionBarHeight);
            rootViewStyle?.setUnscopedCssVariable('--actionBarHeight', nActionBarHeight + '');
        }
        const nActionBarButtonHeight = nActionBarHeight - 10;
        actionBarButtonHeight.set(nActionBarButtonHeight);
        rootViewStyle?.setUnscopedCssVariable('--actionBarButtonHeight', nActionBarButtonHeight + '');
        updateRootCss();
    } else {
        updateIOSWindowInset();
    }
}
Application.on(Application.initRootViewEvent, onInitRootViewFromEvent);
Application.on(Application.orientationChangedEvent, onOrientationChanged);
if (__ANDROID__) {
    Application.android.on(Application.android.activityStartedEvent, () => {
        const resources = Utils.android.getApplicationContext().getResources();
        isRTL.set(resources.getConfiguration().getLayoutDirection() === 1);
    });
}

export function updateThemeColors(theme: Themes, colorTheme: ColorThemes = ApplicationSettings.getString(SETTINGS_COLOR_THEME, DEFAULT_COLOR_THEME) as ColorThemes, force = false) {
    try {
        // DEV_LOG && console.log('updateThemeColors', theme, colorTheme);
        const currentColors = get(colors);
        let rootView = Application.getRootView();
        if (rootView?.parent) {
            rootView = rootView.parent as any;
        }
        const rootViewStyle = rootView?.style;
        // no root view yet at launch on iOS: the colors still have to be computed, the css variables follow once it exists
        if (__ANDROID__ && !rootViewStyle) {
            return;
        }
        // rootViewStyle?.setUnscopedCssVariable('--fontScale', fontScale + '');
        if (__ANDROID__) {
            const activity = Application.android.startActivity;
            // we also update system font scale so that our UI updates correcly
            updateSystemFontScale(Utils.android.getApplicationContext().getResources().getConfiguration().fontScale);
            Object.keys(currentColors).forEach((c) => {
                if (c.endsWith('Disabled')) {
                    return;
                }
                if (c === 'colorBackground') {
                    currentColors.colorBackground = new Color(AppUtilsAndroid.getColorFromInt(activity, 16842801)).hex;
                } else if (c === 'popupMenuBackground') {
                    currentColors.popupMenuBackground = new Color(AppUtilsAndroid.getColorFromInt(activity, 16843126)).hex;
                } else {
                    currentColors[c] = new Color(AppUtilsAndroid.getColorFromName(activity, c)).hex;
                }
            });
        } else {
            const themeColors = require(`~/themes/${colorTheme}.json`);
            if (theme === 'dark' || theme === 'black') {
                Object.assign(currentColors, themeColors.dark);
            } else {
                Object.assign(currentColors, themeColors.light);
            }
            themer.setPrimaryColor(currentColors.colorPrimary);
            themer.setOnPrimaryColor(currentColors.colorOnPrimary);
            themer.setPrimaryColor(currentColors.colorPrimary);
            themer.setSecondaryColor(currentColors.colorSecondary);
            themer.setSurfaceColor(currentColors.colorSurface);
            themer.setOnSurfaceColor(currentColors.colorOnSurface);
        }

        if (colorTheme === 'eink') {
            currentColors.colorWidgetBackground = currentColors.colorSurface;
            currentColors.colorSurfaceTint = new Color(currentColors.colorPrimary).darken(10).hex;
            currentColors.colorSurfaceContainerHigh = new Color(currentColors.colorSurfaceContainer).darken(10).hex;
            currentColors.colorSurfaceContainerHighest = new Color(currentColors.colorSurfaceContainer).darken(20).hex;
        } else {
            currentColors.colorWidgetBackground = new Color(currentColors.colorSurface).setAlpha(230).hex;
            if (theme === 'black') {
                currentColors.colorBackground = '#000000';
            }
            const darkTheme = theme === 'dark';
            currentColors.colorSurfaceTint = new Color(currentColors.colorPrimary)[darkTheme ? 'lighten' : 'darken'](10).hex;
            // the default palettes define their own container steps: only the dynamic ones are derived
            if (useDynamicColors) {
                currentColors.colorSurfaceContainerHigh = new Color(currentColors.colorSurfaceContainer)[darkTheme ? 'lighten' : 'darken'](10).hex;
                currentColors.colorSurfaceContainerHighest = new Color(currentColors.colorSurfaceContainer)[darkTheme ? 'lighten' : 'darken'](20).hex;
            }
        }

        // the peak finder panel style: hairline outlines and a primary tint, all solid on e-ink which dithers alpha
        if (colorTheme === 'eink') {
            currentColors.colorPanel = currentColors.colorSurface;
            currentColors.colorMapControl = currentColors.colorSurface;
            currentColors.colorSurfaceFill = currentColors.colorSurface;
            currentColors.colorCanvas = currentColors.colorBackground;
            currentColors.colorCard = currentColors.colorBackground;
            currentColors.colorFill = currentColors.colorBackground;
            currentColors.colorHairline = currentColors.colorOnSurface;
            currentColors.colorOutlineSoft = currentColors.colorOnSurface;
            currentColors.colorAccentContainer = currentColors.colorSurface;
            currentColors.colorAccentContainerSolid = currentColors.colorSurface;
        } else {
            const dark = theme === 'dark' || theme === 'black';
            currentColors.colorPanel = new Color(currentColors.colorSurface).setAlpha(247).hex;
            // M3 expressive: map buttons are opaque container_high; iOS keeps a see-through fill under the glass fallback
            currentColors.colorMapControl = __ANDROID__ ? currentColors.colorSurfaceContainerHigh : new Color(currentColors.colorSurface).setAlpha(200).hex;
            // a tile a step off the sheet it sits on
            currentColors.colorSurfaceFill = new Color(currentColors.colorOnSurface).setAlpha(8).hex;
            currentColors.colorHairline = new Color(currentColors.colorOnSurface).setAlpha(31).hex;
            currentColors.colorOutlineSoft = new Color(currentColors.colorOnSurface).setAlpha(64).hex;
            currentColors.colorAccentContainer = new Color(currentColors.colorPrimary).setAlpha(dark ? 41 : 31).hex;
            // the same tint made opaque, for buttons floating over the map
            const blend = (base: string, over: string, amount: number) => {
                const from = new Color(base);
                const to = new Color(over);
                const mix = (start: number, end: number) => Math.round(start + (end - start) * amount);
                return new Color(255, mix(from.r, to.r), mix(from.g, to.g), mix(from.b, to.b)).hex;
            };
            currentColors.colorAccentContainerSolid = blend(currentColors.colorSurface, currentColors.colorPrimary, (dark ? 41 : 31) / 255);
            // grouped lists: the flat page colour, cards a container step above it
            currentColors.colorCanvas = currentColors.colorBackground;
            // iOS system fill: a tile on glass, grey whatever is under it
            currentColors.colorFill = new Color(255, 118, 118, 128).setAlpha(dark ? 77 : 31).hex;
            currentColors.colorCard = __IOS__ ? currentColors.colorSurfaceContainer : currentColors.colorSurfaceContainerLow;
        }
        currentColors.colorOnSurfaceVariant2 = new Color(currentColors.colorOnSurfaceVariant).setAlpha(170).hex;
        currentColors.colorOnSurfaceDisabled = new Color(currentColors.colorOnSurface).setAlpha(50).hex;
        Object.keys(currentColors).forEach((c) => {
            rootViewStyle?.setUnscopedCssVariable('--' + c, currentColors[c]);
        });
        colors.set(currentColors);
        Application.notify({ eventName: 'colorsChange', colors: currentColors });
        // DEV_LOG && console.log('changed colors', rootView, JSON.stringify(currentColors));
        rootView?._onCssStateChange();
        const rootModalViews = rootView?._getRootModalViews();
        rootModalViews?.forEach((rootModalView) => rootModalView._onCssStateChange());
    } catch (error) {
        console.error(error, error.stack);
    }
}
