<script context="module" lang="ts">
    import { share } from '@akylas/nativescript-app-utils/share';
    import { isPermResultAuthorized, request } from '@nativescript-community/perms';
    import { SDK_VERSION } from '@nativescript-community/sentry';
    import { Template } from '@nativescript-community/svelte-native/components';
    import { openFilePicker, pickFolder, saveFile } from '@nativescript-community/ui-document-picker';
    import { showBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte';
    import { alert, confirm, prompt } from '@nativescript-community/ui-dialogs';
    import { TextField, TextFieldProperties } from '@nativescript-community/ui-textfield';
    import { TextView } from '@nativescript-community/ui-textview';
    import { AccessibilityRole, ApplicationSettings, Device, File, Folder, ScrollView, StackLayout, Utils, path } from '@nativescript/core';
    import BaseSettingsPage from '@shared/components/BaseSettingsPage.svelte';
    import { presentInAppSponsorBottomsheet } from '@shared/utils/inapp-purchase';
    import { Sentry, startSentry, stopSentry } from '@shared/utils/sentry';
    import { showError } from '@shared/utils/showError';
    import dayjs from 'dayjs';
    import { GeoHandler } from '~/handlers/GeoHandler';
    import { formatDistance, formatSize } from '~/helpers/formatter';
    import { get } from 'svelte/store';
    import type { SettingsStore } from '~/stores/settingsStore';
    import { terrain3dSettingRows } from '~/components/map/terrain3dSettingRows';
    import { type PeakFinderSettingRow, peakFinderSettingRows } from '~/components/peaks/peakFinderSettingRows';
    import { peakFinderEnabled, routeSunLight, terrain3dEnabled } from '~/stores/terrainStore';
    import { clock_24, getLocaleDisplayName, l, lc, onMapLanguageChanged, selectLanguage, selectMapLanguage, slc } from '~/helpers/locale';
    import { colorTheme, colorThemeChoices, getColorThemeDisplayName, getThemeDisplayName, theme, themeChoices } from '~/helpers/theme';
    import { DEFAULT_IMPERIAL_UINTS, DEFAULT_METRIC_UINTS, UNITS, UNIT_FAMILIES, availableUnits, unitFamilies, unitFamily } from '~/helpers/units';
    import { showGesturesTutorial } from '~/mapModules/features/gestures';
    import { allRouteFeatures, routeFeatures } from '~/routeFeatures/registry';
    import { getMapContext } from '~/mapModules/MapModule';
    import { onServiceLoaded } from '~/services/BgService.common';
    import { packageService } from '~/services/PackageService';
    import { clearNetworkCache, getNetworkCacheMaxAge, getNetworkCacheSize } from '~/services/networkCache';
    import { getNavigationSettingsOptions } from '~/stores/navigationStore';
    import { clickHandlerLayerFilter, immersive, layerProps, osmItemDetails, useSystemGeocodeAddress } from '~/stores/mapStore';
    import {
        DEFAULT_NETWORK_CACHE_MAX_AGE,
        DEFAULT_TILE_SERVER_AUTO_START,
        DEFAULT_TILE_SERVER_PORT,
        DEFAULT_VALHALLA_MAX_DISTANCE_AUTO,
        DEFAULT_VALHALLA_MAX_DISTANCE_BICYCLE,
        DEFAULT_VALHALLA_MAX_DISTANCE_PEDESTRIAN,
        DEFAULT_VALHALLA_ONLINE_URL,
        SETTINGS_ENABLE_CRASH_REPORT,
        SETTINGS_IMPERIAL,
        SETTINGS_NETWORK_CACHE_MAX_AGE,
        SETTINGS_TILE_SERVER_AUTO_START,
        SETTINGS_TILE_SERVER_PORT,
        SETTINGS_UNITS,
        SETTINGS_VALHALLA_MAX_DISTANCE_AUTO,
        SETTINGS_VALHALLA_MAX_DISTANCE_BICYCLE,
        SETTINGS_VALHALLA_MAX_DISTANCE_PEDESTRIAN,
        SETTINGS_VALHALLA_MAX_DISTANCE_TRACE,
        SETTINGS_VALHALLA_ONLINE_URL
    } from '~/utils/constants';
    import SettingsRow from '~/components/settings/SettingsRow.svelte';
    import SettingsSegment from '~/components/settings/SettingsSegment.svelte';
    import SettingsSlider from '~/components/settings/SettingsSlider.svelte';
    import AppBar from '~/components/ui/AppBar.svelte';
    import AppBarItem from '~/components/ui/AppBarItem.svelte';
    import AppPage from '~/components/ui/AppPage.svelte';
    import { DEFAULT_HIBREAK_REFRESH_DELAY, isHibreakAvailable } from '~/utils/screen';
    import { panelPopoverStyle, showSettings, showSnack } from '~/utils/ui';
    import { confirmRestartApp, createView, hideLoading, openLink, showLoading } from '~/utils/ui/index.common';
    import { ANDROID_30, getAndroidRealPath, getItemsDataFolder, getSavedMBTilesDir, moveFileOrFolder, resetItemsDataFolder, setItemsDataFolder } from '~/utils/utils';
    import { pickLocalDataFolder } from '~/mapModules/localData/folder';
    import { colors, fonts, imperial, unitsSettings } from '~/variables';

    const version = __APP_VERSION__ + ' Build ' + __APP_BUILD_NUMBER__;

    const numberTextFieldProperties = {
        keyboardType: 'number',
        autocapitalizationType: 'none',
        autocorrect: false
    } as TextFieldProperties;
    const textTextFieldProperties = {
        autocapitalizationType: 'none',
        autocorrect: false
    } as TextFieldProperties;

    const formatMilliseconds = (value: number) => value + ' ms';

    /** the a9 watch needs its screen woken for the gps to keep reporting */
    const isA9Watch = __ANDROID__ && Device.model === 'HLTE556N';
    const dataPathsAvailable = __ANDROID__ && !PLAY_STORE_BUILD && ANDROID_30;
    const mbtilesPathAvailable = dataPathsAvailable || __CATALYST__;
</script>

<script lang="ts">
    let settingsPage: BaseSettingsPage;

    export let title = null;
    export let id = 'settingsPage';
    export let actionBarButtons = [
        { icon: 'res://ph_share_network', id: 'share', label: lc('share') },
        { icon: 'res://ph_github_logo', id: 'github', label: 'GitHub' }
    ];
    export let subSettingsOptions: string = null;
    export let searchable: boolean = null;
    export let options: any[] = null;
    if (!options && subSettingsOptions) {
        options = getSubSettings(subSettingsOptions);
    }

    let refresh: (force?: boolean, filter?: string) => void;

    // the shared page opens a popover for a slider and a prompt: here a slider is its own row, with the slider in it
    function itemTemplateSelector(item: { type?: string; icon?: string }) {
        if (item.type === 'slider') {
            return 'slider';
        }
        if (item.type) {
            return item.type === 'prompt' ? 'default' : item.type;
        }
        return item.icon ? 'leftIcon' : 'default';
    }
    // search only makes sense on the root page: a sub page is a handful of rows already
    $: searchEnabled = searchable ?? (!subSettingsOptions && !options);

    const customLayers = getMapContext().mapModule('customLayers');
    let geoHandler: GeoHandler;
    onServiceLoaded((handler: GeoHandler) => {
        geoHandler = handler;
        refresh?.();
    });

    // units live in a single json setting, hence this set/reset shim; `variables.ts` reloads them
    // on the `units` key change
    function unitStore(key: string) {
        function save() {
            ApplicationSettings.setString(SETTINGS_UNITS, JSON.stringify(unitsSettings));
        }
        return {
            set(value) {
                unitsSettings[key] = value;
                save();
            },
            reset() {
                delete unitsSettings[key];
                save();
            }
        };
    }

    // map modules read these values through their stores: writing the raw key would persist without
    // notifying them. `BaseSettingsPage` writes `item.store` when there is one
    function storeSlider(store: SettingsStore<number>, title: string, min: number, max: number, step: number, formatter?: (value: number) => string) {
        return {
            id: 'setting',
            type: 'slider',
            key: title,
            title,
            store,
            default: store.defaultValue,
            min,
            max,
            step,
            formatter,
            valueFormatter: formatter,
            currentValue: () => get(store),
            rightValue: () => (formatter ? formatter(get(store)) : get(store) + '')
        };
    }
    // sub page rows' icon tiles, by setting key (or row id when it has none)
    const SUB_SETTING_ICONS: Record<string, string> = {
        theme: 'ph-circle-half',
        color_theme: 'ph-palette',
        auto_black: 'ph-moon',
        clock_24: 'ph-clock',
        [SETTINGS_IMPERIAL]: 'ph-ruler',
        [UNIT_FAMILIES.Distance]: 'ph-arrows-left-right',
        [UNIT_FAMILIES.Speed]: 'ph-gauge',
        temperature: 'ph-thermometer',
        precipitation: 'ph-cloud-rain',
        url_use_inapp_browser: 'ph-globe',
        list_longpress_camera: 'ph-camera',
        immersive: 'ph-arrows-out-simple',
        osmItemDetails: 'ph-storefront',
        useSystemGeocodeAddress: 'ph-device-mobile',
        startDirDest: 'ph-signpost',
        [SETTINGS_VALHALLA_ONLINE_URL]: 'ph-link',
        location_distance_from_route: 'ph-path',
        [SETTINGS_VALHALLA_MAX_DISTANCE_PEDESTRIAN]: 'ph-person-simple-walk',
        [SETTINGS_VALHALLA_MAX_DISTANCE_BICYCLE]: 'ph-bicycle',
        [SETTINGS_VALHALLA_MAX_DISTANCE_AUTO]: 'ph-car',
        [SETTINGS_VALHALLA_MAX_DISTANCE_TRACE]: 'ph-line-segments',
        chart_max_filter: 'ph-funnel',
        chart_elevation_min_range: 'ph-arrows-vertical',
        elevation_profile_smooth_window: 'ph-wave-sine',
        elevation_profile_filter_step: 'ph-stairs',
        data_path: 'ph-folder',
        items_data_path: 'ph-folder-simple',
        [SETTINGS_NETWORK_CACHE_MAX_AGE]: 'ph-clock-countdown',
        clear_network_cache: 'ph-trash',
        [SETTINGS_TILE_SERVER_AUTO_START]: 'ph-hard-drives',
        [SETTINGS_TILE_SERVER_PORT]: 'ph-plugs',
        route_image_capture: 'ph-image',
        clickHandlerLayerFilter: 'ph-cursor-click',
        clickRadius: 'ph-circle-dashed',
        stop_gps_background: 'ph-crosshair-simple',
        gps_update_distance: 'ph-map-pin-area',
        gps_desired_accuracy: 'ph-crosshair',
        show_accuracy_marker: 'ph-target',
        draw_onroute_live_data: 'ph-path',
        a9_background_location_screenrefresh: 'ph-monitor',
        a9_background_location_screenrefresh_delay: 'ph-timer',
        token: 'ph-key',
        [SETTINGS_ENABLE_CRASH_REPORT]: 'ph-bug',
        gestures: 'ph-hand-tap',
        third_party: 'ph-package',
        feedback: 'ph-chat-circle-text',
        review: 'ph-star',
        export_settings: 'ph-export',
        import_settings: 'ph-download-simple'
    };
    function withIcons<T extends { type?: string; icon?: string; key?: string; id?: string }>(rows: T[]): T[] {
        return rows.map((row) => {
            if (row.icon || row.type === 'header' || row.type === 'sectionheader') {
                return row;
            }
            const icon = SUB_SETTING_ICONS[row.key] || SUB_SETTING_ICONS[row.id];
            return icon ? { ...row, icon } : row;
        });
    }
    const DAY_SECONDS = 24 * 60 * 60;
    const networkCacheDurations = () => [
        { value: 7 * DAY_SECONDS, title: lc('network_cache_week') },
        { value: 30 * DAY_SECONDS, title: lc('network_cache_month') },
        { value: DEFAULT_NETWORK_CACHE_MAX_AGE, title: lc('network_cache_months_2') },
        { value: 180 * DAY_SECONDS, title: lc('network_cache_months_6') }
    ];
    const ROUTE_FEATURE_PAGE = 'route_feature:';
    function storeSwitch(store: SettingsStore<boolean>, title: string, description?: string) {
        return { type: 'switch', key: title, title, description, store, value: get(store) };
    }
    function sharedSettingItem(row: PeakFinderSettingRow) {
        switch (row.type) {
            case 'sectionheader':
                return { type: 'sectionheader', title: row.title };
            case 'switch':
                return storeSwitch(row.store, row.title, row.description);
            case 'slider':
                return { ...storeSlider(row.store, row.title, row.min, row.max, row.step, row.format), description: row.description };
            case 'segment':
                return {
                    id: 'setting',
                    key: row.title,
                    title: row.title,
                    description: row.description,
                    store: row.store,
                    valueType: 'string',
                    currentValue: () => get(row.store),
                    rightValue: () => row.options.find((option) => option.value === get(row.store))?.title ?? get(row.store),
                    values: row.options.map((option) => ({ title: option.title, value: option.value }))
                };
            default:
                return null;
        }
    }

    function getSubSettings(id: string): any[] {
        // the page of one route analysis feature, opened from its row or from its lens' menu
        if (id?.startsWith(ROUTE_FEATURE_PAGE)) {
            return (get(allRouteFeatures).find((feature) => feature.id === id.slice(ROUTE_FEATURE_PAGE.length))?.settings?.() ?? []).map(sharedSettingItem);
        }
        switch (id) {
            case 'appearance':
                return [
                    { type: 'sectionheader', title: lc('theme.title') },
                    {
                        type: 'segment',
                        key: 'theme',
                        options: themeChoices().map((value) => ({ value, title: getThemeDisplayName(value) })),
                        currentValue: () => theme,
                        onSelect: (value: string) => ApplicationSettings.setString('theme', value)
                    },
                    { type: 'sectionheader', title: lc('color_theme.title') },
                    {
                        type: 'segment',
                        key: 'color_theme',
                        options: colorThemeChoices().map((value) => ({ value, title: getColorThemeDisplayName(value) })),
                        currentValue: () => colorTheme,
                        onSelect: (value: string) => ApplicationSettings.setString('color_theme', value)
                    },
                    // the switches are a group of their own, without a label
                    { type: 'sectionheader', title: ' ' },
                    {
                        type: 'switch',
                        key: 'auto_black',
                        title: lc('auto_black'),
                        value: ApplicationSettings.getBoolean('auto_black', false)
                    },
                    {
                        type: 'switch',
                        key: 'clock_24',
                        value: clock_24,
                        title: lc('hours_24_clock')
                    }
                ];
            case 'units':
                return [
                    {
                        type: 'switch',
                        id: SETTINGS_IMPERIAL,
                        title: lc('imperial_units'),
                        description: lc('imperial_units_desc'),
                        value: $imperial
                    },
                    {
                        type: 'sectionheader',
                        title: lc('custom_units')
                    },
                    ...unitFamilies().map((family) => ({
                        id: 'setting',
                        store: unitStore(family),
                        key: family,
                        valueType: 'string',
                        title: lc(unitFamily(family).title),
                        currentValue: () => unitsSettings[family] ?? ($imperial ? DEFAULT_IMPERIAL_UINTS : DEFAULT_METRIC_UINTS)[family],
                        rightValue: () => unitsSettings[family] ?? ($imperial ? DEFAULT_IMPERIAL_UINTS : DEFAULT_METRIC_UINTS)[family],
                        values: availableUnits(family).map((unit) => ({ title: unit, value: unit }))
                    }))
                ];
            case 'behavior':
                return [
                    {
                        type: 'switch',
                        key: 'url_use_inapp_browser',
                        value: ApplicationSettings.getBoolean('url_use_inapp_browser', true),
                        title: lc('url_use_inapp_browser')
                    },
                    {
                        type: 'switch',
                        key: 'osmItemDetails',
                        store: osmItemDetails,
                        value: $osmItemDetails,
                        title: lc('osm_item_details'),
                        description: lc('osm_item_details_desc')
                    }
                ].concat(
                    __ANDROID__
                        ? ([
                              {
                                  type: 'switch',
                                  key: 'list_longpress_camera',
                                  value: ApplicationSettings.getBoolean('list_longpress_camera', false),
                                  title: lc('longpress_list_open_camera')
                              },
                              {
                                  type: 'switch',
                                  key: 'immersive',
                                  store: immersive,
                                  value: $immersive,
                                  title: lc('immersive_mode')
                              }
                          ] as any)
                        : []
                );
            case 'address':
                return [
                    {
                        type: 'switch',
                        key: 'useSystemGeocodeAddress',
                        store: useSystemGeocodeAddress,
                        value: $useSystemGeocodeAddress,
                        title: lc('use_system_geocoding_address')
                    }
                ];
            case 'directions':
                return [
                    {
                        type: 'switch',
                        key: 'startDirDest',
                        value: ApplicationSettings.getBoolean('startDirDest', false),
                        title: lc('start_direction_dest')
                    },
                    {
                        id: 'setting',
                        type: 'prompt',
                        title: lc('valhalla_online_url'),
                        description: () => ApplicationSettings.getString(SETTINGS_VALHALLA_ONLINE_URL, DEFAULT_VALHALLA_ONLINE_URL),
                        currentValue: () => ApplicationSettings.getString(SETTINGS_VALHALLA_ONLINE_URL, DEFAULT_VALHALLA_ONLINE_URL),
                        onUpdate: (key, value) => packageService.setOnlineRoutingUrl(ApplicationSettings.getString(SETTINGS_VALHALLA_ONLINE_URL, DEFAULT_VALHALLA_ONLINE_URL)),
                        key: SETTINGS_VALHALLA_ONLINE_URL,
                        valueType: 'string',
                        textFieldProperties: {
                            keyboardType: 'url',
                            autocapitalizationType: 'none',
                            autocorrect: false
                        } as TextFieldProperties
                    },
                    {
                        id: 'setting',
                        type: 'slider',
                        title: lc('location_distance_from_route'),
                        description: lc('location_distance_from_route_desc'),
                        key: 'location_distance_from_route',
                        default: 15,
                        min: 5,
                        max: 100,
                        step: 5,
                        formatter: formatDistance,
                        valueFormatter: formatDistance,
                        currentValue: () => ApplicationSettings.getNumber('location_distance_from_route', 15),
                        rightValue: () => formatDistance(ApplicationSettings.getNumber('location_distance_from_route', 15))
                    }
                ];
            case 'navigation':
                return getNavigationSettingsOptions();
            case 'valhalla':
                return [
                    {
                        key: SETTINGS_VALHALLA_MAX_DISTANCE_PEDESTRIAN,
                        title: lc('offline_routing_pedestrian_max_distance'),
                        default: DEFAULT_VALHALLA_MAX_DISTANCE_PEDESTRIAN,
                        min: 10000,
                        max: 500000,
                        step: 10000
                    },
                    {
                        key: SETTINGS_VALHALLA_MAX_DISTANCE_BICYCLE,
                        title: lc('offline_routing_bicycle_max_distance'),
                        default: DEFAULT_VALHALLA_MAX_DISTANCE_BICYCLE,
                        min: 10000,
                        max: 1000000,
                        step: 10000
                    },
                    {
                        key: SETTINGS_VALHALLA_MAX_DISTANCE_AUTO,
                        title: lc('offline_routing_auto_max_distance'),
                        default: DEFAULT_VALHALLA_MAX_DISTANCE_AUTO,
                        min: 100000,
                        max: 10000000,
                        step: 100000
                    },
                    {
                        key: SETTINGS_VALHALLA_MAX_DISTANCE_TRACE,
                        title: lc('offline_routing_trace_max_distance'),
                        default: DEFAULT_VALHALLA_MAX_DISTANCE_AUTO,
                        min: 100000,
                        max: 10000000,
                        step: 100000
                    }
                ].map((setting) => ({
                    ...setting,
                    id: 'setting',
                    type: 'slider',
                    formatter: formatDistance,
                    valueFormatter: formatDistance,
                    onUpdate: (key, value) => packageService.setValhallaSetting(setting.key, setting.default),
                    currentValue: () => ApplicationSettings.getNumber(setting.key, setting.default),
                    rightValue: () => formatDistance(ApplicationSettings.getNumber(setting.key, setting.default))
                }));
            case 'route_analysis':
                // `dynamic`: this page is rebuilt when a switch changes, a feature's settings row sits under it while on
                return [
                    { type: 'sectionheader', title: lc('route_features'), dynamic: 'route_analysis' },
                    ...get(allRouteFeatures)
                        .filter((feature) => feature.setting)
                        .map((feature) =>
                            // a feature with settings is one row: its switch, then a divider and a chevron, a tap elsewhere opens its page
                            feature.settings
                                ? { type: 'featureswitch', key: feature.setting.title(), title: feature.setting.title(), store: feature.setting.store, value: get(feature.setting.store), page: ROUTE_FEATURE_PAGE + feature.id }
                                : storeSwitch(feature.setting.store, feature.setting.title())
                        )
                ];
            case 'terrain_3d':
                return [{ ...storeSwitch(terrain3dEnabled, lc('terrain_3d'), lc('terrain_3d_settings')), icon: 'ph-cube' }, ...terrain3dSettingRows(undefined, get(routeSunLight) !== null).map(sharedSettingItem).filter(Boolean)];
            case 'peak_finder':
                return [
                    { ...storeSwitch(peakFinderEnabled, lc('peak_finder'), lc('peak_finder_settings')), icon: 'ph-mountains' },
                    ...peakFinderSettingRows().map(sharedSettingItem).filter(Boolean)
                ];
            case 'map_data':
                return (
                    mbtilesPathAvailable
                        ? [
                              {
                                  id: 'data_path',
                                  title: lc('map_data_path'),
                                  description: getSavedMBTilesDir
                              },
                              ...(dataPathsAvailable
                                  ? [
                                        {
                                            id: 'items_data_path',
                                            title: lc('items_data_path'),
                                            description: getItemsDataFolder
                                        }
                                    ]
                                  : [])
                          ]
                        : ([] as any[])
                ).concat([
                    {
                        type: 'switch',
                        key: SETTINGS_TILE_SERVER_AUTO_START,
                        value: ApplicationSettings.getBoolean(SETTINGS_TILE_SERVER_AUTO_START, DEFAULT_TILE_SERVER_AUTO_START),
                        title: lc('auto_start_tile_server')
                    },
                    {
                        id: 'setting',
                        // a port is an arbitrary number, not a range to drag through
                        type: 'prompt',
                        title: lc('tile_server_port'),
                        key: SETTINGS_TILE_SERVER_PORT,
                        default: DEFAULT_TILE_SERVER_PORT,
                        textFieldProperties: numberTextFieldProperties,
                        currentValue: () => ApplicationSettings.getNumber(SETTINGS_TILE_SERVER_PORT, DEFAULT_TILE_SERVER_PORT),
                        rightValue: () => ApplicationSettings.getNumber(SETTINGS_TILE_SERVER_PORT, DEFAULT_TILE_SERVER_PORT)
                    },
                    {
                        type: 'switch',
                        key: 'route_image_capture',
                        value: ApplicationSettings.getBoolean('route_image_capture', false),
                        title: lc('route_item_image_capture')
                    },
                    {
                        id: 'setting',
                        type: 'prompt',
                        title: lc('click_handler_layer_filter'),
                        description: () => $clickHandlerLayerFilter,
                        currentValue: () => $clickHandlerLayerFilter,
                        onUpdate: () => getMapContext().mapModules.customLayers.updateClickHandlerLayerFilter(),
                        key: 'clickHandlerLayerFilter',
                        store: clickHandlerLayerFilter,
                        valueType: 'string',
                        textFieldProperties: textTextFieldProperties
                    },
                    {
                        ...layerProps.getSettingsOptions('clickRadius'),
                        // the carto style parameters are not plain settings: they go through the props proxy
                        store: { set: (value) => (layerProps['clickRadius'] = value) }
                    },
                    { type: 'sectionheader', title: lc('network_cache') },
                    {
                        id: 'setting',
                        key: SETTINGS_NETWORK_CACHE_MAX_AGE,
                        title: lc('network_cache_duration'),
                        description: lc('network_cache_duration_desc'),
                        default: DEFAULT_NETWORK_CACHE_MAX_AGE,
                        values: networkCacheDurations(),
                        currentValue: getNetworkCacheMaxAge,
                        rightValue: () => networkCacheDurations().find((duration) => duration.value === getNetworkCacheMaxAge())?.title
                    },
                    {
                        id: 'clear_network_cache',
                        title: lc('clear_network_cache'),
                        description: () => lc('network_cache_size', formatSize(getNetworkCacheSize()))
                    }
                ] as any[]);
            case 'geolocation': {
                const newItems = [];
                const geoSettings = geoHandler?.getWatchSettings() ?? {};
                Object.keys(geoSettings).forEach((key) => {
                    const setting = geoSettings[key];
                    newItems.push({
                        key,
                        rightValue: setting.formatter ? () => setting.formatter(setting.value()) : setting.value,
                        currentValue: setting.value,
                        // without this a slider shows the raw number while being dragged
                        valueFormatter: setting.formatter,
                        ...setting,
                        id: 'setting'
                    });
                });
                newItems.push(
                    {
                        type: 'switch',
                        key: 'show_accuracy_marker',
                        value: ApplicationSettings.getBoolean('show_accuracy_marker', true),
                        title: lc('show_accuracy_marker')
                    },
                    {
                        type: 'switch',
                        key: 'draw_onroute_live_data',
                        value: ApplicationSettings.getBoolean('draw_onroute_live_data', false),
                        title: lc('draw_onroute_live_data')
                    }
                );
                return newItems;
            }
            case 'a9':
                return [
                    {
                        type: 'switch',
                        key: 'a9_background_location_screenrefresh',
                        value: ApplicationSettings.getBoolean('a9_background_location_screenrefresh', false),
                        title: lc('a9_refresh_screen_on_location')
                    },
                    {
                        id: 'setting',
                        type: 'slider',
                        title: lc('a9_background_location_screenrefresh_delay'),
                        key: 'a9_background_location_screenrefresh_delay',
                        default: 100,
                        min: 0,
                        max: 2000,
                        step: 50,
                        // a sub second delay, so milliseconds rather than the duration formatter
                        formatter: formatMilliseconds,
                        valueFormatter: formatMilliseconds,
                        currentValue: () => ApplicationSettings.getNumber('a9_background_location_screenrefresh_delay', 100),
                        rightValue: () => formatMilliseconds(ApplicationSettings.getNumber('a9_background_location_screenrefresh_delay', 100))
                    }
                ];
            case 'hibreak':
                return [
                    {
                        type: 'switch',
                        key: 'hibreak_screenrefresh',
                        value: ApplicationSettings.getBoolean('hibreak_screenrefresh', false),
                        title: lc('hibreak_refresh_screen'),
                        description: lc('hibreak_refresh_screen_desc')
                    },
                    {
                        id: 'setting',
                        type: 'slider',
                        title: lc('hibreak_screenrefresh_delay'),
                        description: lc('hibreak_screenrefresh_delay_desc'),
                        key: 'hibreak_screenrefresh_delay',
                        default: DEFAULT_HIBREAK_REFRESH_DELAY,
                        min: 2000,
                        max: 60000,
                        step: 500,
                        formatter: formatMilliseconds,
                        valueFormatter: formatMilliseconds,
                        currentValue: () => ApplicationSettings.getNumber('hibreak_screenrefresh_delay', DEFAULT_HIBREAK_REFRESH_DELAY),
                        rightValue: () => formatMilliseconds(ApplicationSettings.getNumber('hibreak_screenrefresh_delay', DEFAULT_HIBREAK_REFRESH_DELAY))
                    },
                    {
                        type: 'switch',
                        key: 'hibreak_screenrefresh_light',
                        value: ApplicationSettings.getBoolean('hibreak_screenrefresh_light', false),
                        title: lc('hibreak_screenrefresh_light'),
                        description: lc('hibreak_screenrefresh_light_desc')
                    },
                    {
                        type: 'switch',
                        key: 'hibreak_screenrefresh_keep_lock',
                        value: ApplicationSettings.getBoolean('hibreak_screenrefresh_keep_lock', false),
                        title: lc('hibreak_screenrefresh_keep_lock'),
                        description: lc('hibreak_screenrefresh_keep_lock_desc')
                    }
                ];
            case 'api_keys':
                return Object.keys(customLayers.tokenKeys).map((token) => ({
                    id: 'token',
                    token,
                    value: customLayers.tokenKeys[token]
                }));
            case 'debugging':
                return PLAY_STORE_BUILD
                    ? [
                          {
                              type: 'switch',
                              id: SETTINGS_ENABLE_CRASH_REPORT,
                              title: lc('crash_report'),
                              description: lc('crash_report_desc'),
                              value: ApplicationSettings.getBoolean(SETTINGS_ENABLE_CRASH_REPORT, PLAY_STORE_BUILD)
                          }
                      ]
                    : [];
            default:
                break;
        }
        return null;
    }

    function getAvailableOptions() {
        return (
            options ||
            (
                [
                    {
                        type: 'header',
                        title: lc('donate')
                    },
                    {
                        type: 'sectionheader',
                        title: lc('general')
                    },
                    {
                        id: 'language',
                        asValue: true,
                        icon: 'ph-translate',
                        description: () => getLocaleDisplayName(),
                        title: lc('language')
                    },
                    {
                        id: 'sub_settings',
                        icon: 'ph-palette',
                        title: lc('appearance'),
                        description: lc('appearance_settings'),
                        options: () => getSubSettings('appearance')
                    },
                    {
                        id: 'sub_settings',
                        icon: 'ph-ruler',
                        title: lc('units'),
                        description: lc('units_settings'),
                        options: () => getSubSettings('units')
                    },
                    {
                        id: 'sub_settings',
                        icon: 'ph-cards',
                        title: lc('behavior'),
                        description: lc('behavior_settings'),
                        options: () => getSubSettings('behavior')
                    },
                    {
                        type: 'sectionheader',
                        title: lc('map')
                    },
                    {
                        id: 'map_language',
                        asValue: true,
                        icon: 'ph-globe-hemisphere-west',
                        description: () => getLocaleDisplayName(ApplicationSettings.getString('map_language')),
                        title: lc('map_language')
                    },
                    {
                        id: 'sub_settings',
                        icon: 'ph-database',
                        title: lc('map_data'),
                        description: lc('map_data_settings'),
                        options: () => getSubSettings('map_data')
                    },
                    {
                        id: 'sub_settings',
                        icon: 'ph-cube',
                        title: lc('terrain_3d'),
                        description: lc('terrain_3d_settings'),
                        options: () => getSubSettings('terrain_3d')
                    },
                    {
                        id: 'sub_settings',
                        icon: 'ph-mountains',
                        title: lc('peak_finder'),
                        description: lc('peak_finder_settings'),
                        options: () => getSubSettings('peak_finder')
                    },
                    {
                        id: 'sub_settings',
                        icon: 'ph-map-pin',
                        title: lc('address'),
                        description: lc('address_settings'),
                        options: () => getSubSettings('address')
                    },
                    {
                        id: 'sub_settings',
                        icon: 'ph-key',
                        title: lc('api_keys'),
                        description: lc('api_keys_settings'),
                        options: () => getSubSettings('api_keys')
                    },
                    {
                        type: 'sectionheader',
                        title: lc('routing')
                    },
                    {
                        id: 'sub_settings',
                        icon: 'ph-signpost',
                        title: lc('directions'),
                        description: lc('directions_settings'),
                        options: () => getSubSettings('directions')
                    },
                    {
                        id: 'sub_settings',
                        icon: 'ph-navigation-arrow',
                        title: lc('navigation'),
                        description: lc('navigation_settings'),
                        options: () => getSubSettings('navigation')
                    }
                ] as any[]
            )
                .concat(
                    packageService.offlineRoutingSearchService
                        ? [
                              {
                                  id: 'sub_settings',
                                  icon: 'ph-path',
                                  title: lc('offline_routing'),
                                  description: lc('offline_routing_settings'),
                                  options: () => getSubSettings('valhalla')
                              }
                          ]
                        : []
                )
                .concat([
                    {
                        id: 'sub_settings',
                        icon: 'ph-chart-line',
                        title: lc('route_analysis'),
                        description: lc('route_analysis_settings'),
                        options: () => getSubSettings('route_analysis')
                    },
                    {
                        type: 'sectionheader',
                        title: lc('location')
                    },
                    {
                        id: 'sub_settings',
                        icon: 'ph-crosshair',
                        title: lc('geolocation'),
                        description: lc('geolocation_settings'),
                        options: () => getSubSettings('geolocation')
                    }
                ])
                .concat(
                    isA9Watch
                        ? [
                              {
                                  id: 'sub_settings',
                                  icon: 'ph-watch',
                                  title: lc('a9_settings'),
                                  description: lc('a9_settings_desc'),
                                  options: () => getSubSettings('a9')
                              }
                          ]
                        : []
                )
                .concat(
                    isHibreakAvailable()
                        ? [
                              {
                                  id: 'sub_settings',
                                  icon: 'ph-monitor',
                                  title: lc('hibreak_settings'),
                                  description: lc('hibreak_settings_desc'),
                                  options: () => getSubSettings('hibreak')
                              }
                          ]
                        : []
                )
                .concat([
                    {
                        type: 'sectionheader',
                        title: lc('advanced')
                    }
                ])
                .concat(
                    PLAY_STORE_BUILD
                        ? [
                              {
                                  id: 'sub_settings',
                                  icon: 'ph-bug',
                                  title: lc('debugging'),
                                  description: lc('debugging_settings_desc'),
                                  options: () => getSubSettings('debugging')
                              }
                          ]
                        : []
                )
                .concat([
                    {
                        id: 'gestures',
                        title: lc('gestures_tips'),
                        description: lc('gestures_tips_desc')
                    },
                    {
                        id: 'third_party',
                        title: lc('third_parties'),
                        description: lc('list_used_third_parties')
                    },
                    {
                        id: 'feedback',
                        title: lc('send_feedback')
                    }
                ])
                .concat(
                    PLAY_STORE_BUILD
                        ? [
                              {
                                  id: 'review',
                                  title: lc('review_application')
                              }
                          ]
                        : []
                )
                .concat([
                    {
                        type: 'sectionheader',
                        title: lc('backup_restore')
                    },
                    {
                        id: 'export_settings',
                        title: lc('export_settings'),
                        description: lc('export_settings_desc')
                    },
                    {
                        id: 'import_settings',
                        title: lc('import_settings'),
                        description: lc('import_settings_desc')
                    }
                ])
        );
    }

    function getTitle(item) {
        switch (item.id) {
            case 'token':
                return lc(item.token);
            default:
                return item.title;
        }
    }
    function getDescription(item) {
        switch (item.id) {
            case 'token':
                return item.value || lc('click_to_set_key');
            default:
                return typeof item.description === 'function' ? item.description(item) : item.description;
        }
    }
    function updateItem(item, key = 'key') {
        settingsPage?.updateItem?.(item, key);
    }

    let nbDevModeTap = 0;
    let devModeClearTimer;
    function onTouch(event) {
        if (event.action !== 'down') {
            return;
        }
        nbDevModeTap += 1;
        if (devModeClearTimer) {
            clearTimeout(devModeClearTimer);
        }
        if (nbDevModeTap === 6) {
            const devMode = (customLayers.devMode = !customLayers.devMode);
            nbDevModeTap = 0;
            showSnack({ message: devMode ? 'devmode on' : 'devmode off' });
            refresh?.();
            return;
        }
        devModeClearTimer = setTimeout(() => {
            devModeClearTimer = null;
            nbDevModeTap = 0;
        }, 500);
    }

    async function onLongPress(item, event) {
        try {
            switch (item.id) {
                case 'items_data_path': {
                    let result = await confirm({
                        message: lc('reset_setting', item.title),
                        okButtonText: lc('ok'),
                        cancelButtonText: lc('cancel')
                    });
                    if (!result) {
                        return;
                    }
                    const current = getItemsDataFolder();
                    const resultPath = resetItemsDataFolder();
                    if (resultPath && resultPath !== current) {
                        item.description = resultPath;
                        updateItem(item, 'id');

                        result = await confirm({
                            message: lc('move_items_data_files', current, resultPath),
                            okButtonText: lc('ok'),
                            cancelButtonText: lc('cancel')
                        });
                        if (result) {
                            Folder.fromPath(current)
                                .getEntitiesSync()
                                .forEach((entity) => {
                                    if (entity.name === 'db' || entity.name === 'item_images') {
                                        moveFileOrFolder(entity.path, path.join(resultPath, entity.name));
                                    }
                                });
                        }
                        confirmRestartApp();
                    }
                    break;
                }
                default:
                    // a slider goes back to its default, wherever its value lives
                    if (item.type === 'slider' && item.id === 'setting') {
                        if (item.store) {
                            item.store.reset?.();
                        } else if (item.default !== undefined) {
                            ApplicationSettings.remove(item.key);
                        }
                        updateItem(item);
                    }
            }
        } catch (error) {
            showError(error);
        }
    }

    async function onTap(item, event) {
        try {
            switch (item.id) {
                case 'export_settings': {
                    if (__ANDROID__ && SDK_VERSION < 29) {
                        const permRes = await request('storage');
                        if (!isPermResultAuthorized(permRes)) {
                            throw new Error(lc('missing_storage_perm_settings'));
                        }
                    }
                    const jsonStr = ApplicationSettings.getAllJSON();
                    DEV_LOG && console.log('export_settings', jsonStr);
                    if (jsonStr) {
                        await saveFile({
                            name: `${__APP_ID__}_settings_${dayjs().format('YYYY-MM-DD')}.json`,
                            data: jsonStr
                        });
                    }
                    break;
                }
                case 'import_settings': {
                    const result = await openFilePicker({
                        extensions: ['json'],

                        multipleSelection: false,
                        pickerMode: 0,
                        forceSAF: true
                    });
                    const filePath = result.files[0];
                    DEV_LOG && console.log('import_settings from file picker', filePath, File.exists(filePath));
                    if (filePath && File.exists(filePath)) {
                        showLoading();
                        const text = await File.fromPath(filePath).readText();
                        DEV_LOG && console.log('import_settings', text);
                        const json = JSON.parse(text);
                        const nativePref = ApplicationSettings.getNative();
                        if (__ANDROID__) {
                            const editor = (nativePref as android.content.SharedPreferences).edit();
                            editor.clear();
                            Object.keys(json).forEach((k) => {
                                if (k.startsWith('_')) {
                                    return;
                                }
                                const value = json[k];
                                const type = typeof value;
                                switch (type) {
                                    case 'boolean':
                                        editor.putBoolean(k, value);
                                        break;
                                    case 'number':
                                        editor.putLong(k, java.lang.Double.doubleToRawLongBits(double(value)));
                                        break;
                                    case 'string':
                                        editor.putString(k, value);
                                        break;
                                }
                            });
                            editor.apply();
                        } else {
                            const userDefaults = nativePref as NSUserDefaults;
                            const domain = NSBundle.mainBundle.bundleIdentifier;
                            userDefaults.removePersistentDomainForName(domain);
                            Object.keys(json).forEach((k) => {
                                if (k.startsWith('_')) {
                                    return;
                                }
                                const value = json[k];
                                const type = typeof value;
                                switch (type) {
                                    case 'boolean':
                                        userDefaults.setBoolForKey(value, k);
                                        break;
                                    case 'number':
                                        userDefaults.setDoubleForKey(value, k);
                                        break;
                                    case 'string':
                                        userDefaults.setObjectForKey(value, k);
                                        break;
                                }
                            });
                        }
                        await hideLoading();
                        confirmRestartApp();
                    }
                    break;
                }
                case 'clear_network_cache':
                    clearNetworkCache();
                    updateItem(item, 'id');
                    showSnack({ message: lc('network_cache_cleared') });
                    break;
                case 'share':
                    await share({
                        message: GIT_URL
                    });
                    break;
                case 'github':
                    openLink(GIT_URL);
                    break;
                case 'sponsor':
                    switch (item.type) {
                        case 'librepay':
                            openLink('https://liberapay.com/farfromrefuge');
                            break;
                        case 'patreon':
                            openLink('https://patreon.com/farfromrefuge');
                            break;

                        default:
                            if (__IOS__ && PLAY_STORE_BUILD) {
                                presentInAppSponsorBottomsheet();
                            } else {
                                // Apple requires in-app purchase for donations, so iOS opens github instead
                                openLink(__IOS__ ? GIT_URL : SPONSOR_URL);
                            }
                            break;
                    }
                    break;
                case 'review':
                    openLink(STORE_REVIEW_LINK);
                    break;
                case 'language':
                    await selectLanguage();
                    break;
                case 'map_language':
                    await selectMapLanguage();
                    break;
                case 'feedback': {
                    if (SENTRY_ENABLED) {
                        const view = createView(ScrollView);
                        const stackLayout = createView(StackLayout, {
                            padding: 10
                        });
                        const commentsTF = createView(TextView, {
                            hint: lc('comments'),
                            variant: 'outline',
                            height: 150,
                            returnKeyType: 'done'
                        });
                        const emailTF = createView(TextField, {
                            hint: lc('email'),
                            variant: 'outline',
                            autocapitalizationType: 'none',
                            autocorrect: false,
                            keyboardType: 'email',
                            returnKeyType: 'next'
                        });
                        const nameTF = createView(TextField, {
                            hint: lc('name'),
                            variant: 'outline',
                            returnKeyType: 'next'
                        });
                        stackLayout.addChild(nameTF);
                        stackLayout.addChild(emailTF);
                        stackLayout.addChild(commentsTF);
                        view.content = stackLayout;
                        const result = await confirm({
                            title: lc('send_feedback'),
                            okButtonText: l('send'),
                            cancelButtonText: l('cancel'),
                            view
                        });
                        if (result && nameTF.text?.length && commentsTF.text?.length) {
                            const eventId = Sentry.captureMessage('User Feedback');

                            Sentry.captureUserFeedback({
                                event_id: eventId,
                                name: nameTF.text,
                                email: emailTF.text,
                                comments: commentsTF.text
                            });
                            Sentry.flush();
                            showSnack({ message: l('feedback_sent') });
                        }
                    } else {
                        openLink(GIT_URL + '/issues');
                    }
                    break;
                }
                case 'gestures': {
                    await showGesturesTutorial();
                    break;
                }
                case 'navigation_pages': {
                    const DockPagesSheet = (await import('~/components/navigation/DockPagesSheet.svelte')).default;
                    await showBottomSheet({ view: DockPagesSheet });
                    updateItem(item, 'id');
                    break;
                }
                case 'third_party': {
                    const ThirdPartySoftwareBottomSheet = (await import('~/components/settings/ThirdPartySoftwareBottomSheet.svelte')).default;
                    showBottomSheet({
                        view: ThirdPartySoftwareBottomSheet
                    });
                    break;
                }
                case 'data_path': {
                    if (await pickLocalDataFolder()) {
                        updateItem(item, 'id');
                        confirmRestartApp();
                    }
                    break;
                }
                case 'items_data_path': {
                    const result = await pickFolder({
                        permissions: {
                            read: true,
                            write: true,
                            recursive: true,
                            persistable: true
                        }
                    });
                    const resultPath = result.folders[0];
                    if (resultPath) {
                        const toUsePath = getAndroidRealPath(resultPath);
                        const current = getItemsDataFolder();
                        if (toUsePath !== current) {
                            setItemsDataFolder(toUsePath);
                            item.description = toUsePath;
                            updateItem(item, 'id');

                            const confirmed = await confirm({
                                message: lc('move_items_data_files', current, toUsePath),
                                okButtonText: lc('ok'),
                                cancelButtonText: lc('cancel')
                            });
                            if (confirmed) {
                                Folder.fromPath(current)
                                    .getEntitiesSync()
                                    .forEach((entity) => {
                                        if (entity.name === 'db' || entity.name === 'item_images') {
                                            moveFileOrFolder(entity.path, path.join(toUsePath, entity.name), resultPath + '/' + entity.name);
                                        }
                                    });
                            }
                            alert({
                                title: lc('setting_update'),
                                message: lc('please_restart_app')
                            });
                        }
                    }
                    break;
                }
                case 'token': {
                    const result = await prompt({
                        title: lc('token_key', lc(item.token)),
                        okButtonText: l('save'),
                        cancelButtonText: l('cancel'),
                        autoFocus: true,
                        defaultText: item.value
                    });
                    Utils.dismissSoftInput();
                    if (result && !!result.result && result.text.length > 0) {
                        customLayers.saveToken(item.token, result.text);
                        item.value = result.text;
                        updateItem(item, 'token');
                    }
                    break;
                }
            }
        } catch (err) {
            showError(err);
        } finally {
            hideLoading();
        }
    }

    // the checkbox of a feature's row; the row itself opens the feature's page
    function onFeatureSwitch(item, value: boolean) {
        if (item.value !== value) {
            item.value = value;
            item.store.set(value);
        }
    }

    async function onCheckBox(item, event) {
        switch (item.id) {
            case SETTINGS_ENABLE_CRASH_REPORT:
                ApplicationSettings.setBoolean(item.key || item.id, event.value);
                if (event.value) {
                    startSentry();
                } else {
                    stopSentry();
                }
                return true;
            default:
                return false; // BaseSettingsPage persists it, through the item store when there is one
        }
    }

    onMapLanguageChanged(() => refresh?.());
    $: refresh?.();
    $: if ($routeFeatures && options?.[0]?.dynamic === 'route_analysis') {
        options = getSubSettings('route_analysis');
        refresh?.();
    }
</script>

<BaseSettingsPage
    bind:this={settingsPage}
    {id}
    {itemTemplateSelector}
    collectionViewProps={{ backgroundColor: $colors.colorCanvas }}
    {getDescription}
    {getTitle}
    groupRows={true}
    iconInRow={true}
    itemComponent={SettingsRow}
    pageComponent={AppPage}
    {onCheckBox}
    onItemLongPress={onLongPress}
    onItemTap={onTap}
    optionsProvider={() => withIcons(getAvailableOptions())}
    {searchEnabled}
    sectionHeaderClass="ui-section-label"
    sliderPopoverStyle={panelPopoverStyle($colors)}
    title={title || $slc('settings')}
    bind:refresh>
    <AppBar
        slot="appBar"
        scrollBehavior="lift"
        scrollTargetId="settingsCollectionView"
        searchable={searchEnabled}
        title={title || $slc('settings')}
        translucent={true}
        onSearch={(text) => settingsPage.refresh(true, text)}
        onSearchCancel={() => settingsPage.refresh(true, null)}>
        {#each actionBarButtons as button (button.id)}
            <AppBarItem icon={button.icon} label={button.label} onTap={(event) => onTap({ id: button.id }, event)} />
        {/each}
    </AppBar>

    <Template key="slider" let:item>
        <SettingsSlider {item} />
    </Template>

    <Template key="segment" let:item>
        <SettingsSegment {item} />
    </Template>

    <Template key="featureswitch" let:item>
        <SettingsRow chevron="ph-caret-right" {item} on:tap={() => showSettings({ title: item.title, id: `settings[${item.page}]`, subSettingsOptions: item.page })}>
            <stacklayout orientation="horizontal" verticalAlignment="center">
                <switch accessibilityLabel={item.title} checked={item.value} verticalAlignment="center" on:checkedChange={(event) => onFeatureSwitch(item, event.value)} />
                <absolutelayout backgroundColor={$colors.colorOutlineVariant} height={26} marginLeft={12} marginRight={4} verticalAlignment="center" width={1} />
            </stacklayout>
        </SettingsRow>
    </Template>

    <Template key="header" let:item>
        <gridlayout rows="auto,auto">
            <gridlayout columns="*,auto,auto" margin="10 16 0 16">
                <stacklayout class="ui-donate" orientation="horizontal" verticalAlignment="center" on:tap={(event) => onTap({ id: 'sponsor' }, event)}>
                    <label class="ui-donate-heart" fontFamily={$fonts.phf} text="phf-heart" verticalAlignment="center" />
                    <label class="ui-donate-text" text={item.title} textWrap={true} verticalAlignment="center" />
                </stacklayout>
                {#if __ANDROID__}
                    <image
                        accessibilityLabel="Liberapay"
                        accessibilityRole={AccessibilityRole.Button}
                        borderRadius={6}
                        col={1}
                        height={40}
                        margin="0 10 0 10"
                        rippleColor="white"
                        src="~/assets/images/librepay.png"
                        verticalAlignment="center"
                        on:tap={(event) => onTap({ id: 'sponsor', type: 'librepay' }, event)}
                    />
                    <image
                        accessibilityLabel="Patreon"
                        accessibilityRole={AccessibilityRole.Button}
                        borderRadius={6}
                        col={2}
                        height={40}
                        rippleColor="#f96754"
                        src="~/assets/images/patreon.png"
                        on:tap={(event) => onTap({ id: 'sponsor', type: 'patreon' }, event)}
                    />
                {/if}
            </gridlayout>

            <gridlayout marginTop={20} paddingLeft={16} paddingRight={16} row={1} rows="auto,auto" verticalAlignment="center">
                <image borderRadius={25} col={1} height={50} horizontalAlignment="center" src="res://icon" width={50} />
                <label fontSize={13} horizontalAlignment="center" marginTop={4} row={1} text={version} on:touch={onTouch} />
            </gridlayout>
        </gridlayout>
    </Template>
</BaseSettingsPage>
