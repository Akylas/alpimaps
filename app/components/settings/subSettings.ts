import { ApplicationSettings } from '@nativescript/core';
import type { TextFieldProperties } from '@nativescript-community/ui-textfield';
import { get } from 'svelte/store';
import { ROUTE_FEATURE_PAGE, sharedSettingItem, storeSlider, storeSwitch, unitStore } from '~/components/settings/settingsItems';
import { terrain3dSettingRows } from '~/components/map/terrain3dSettingRows';
import { peakFinderSettingRows } from '~/components/peaks/peakFinderSettingRows';
import type { GeoHandler } from '~/handlers/GeoHandler';
import { formatDistance, formatSize } from '~/helpers/formatter';
import { clock_24, lc } from '~/helpers/locale';
import { colorTheme, colorThemeChoices, getColorThemeDisplayName, getThemeDisplayName, theme, themeChoices } from '~/helpers/theme';
import { DEFAULT_IMPERIAL_UINTS, DEFAULT_METRIC_UINTS, availableUnits, unitFamilies, unitFamily } from '~/helpers/units';
import { getMapContext } from '~/mapModules/MapModule';
import { uiContrastBoost } from '~/stores/appearanceStore';
import { allRouteFeatures } from '~/routeFeatures/registry';
import { getNetworkCacheMaxAge, getNetworkCacheSize } from '~/services/networkCache';
import { packageService } from '~/services/PackageService';
import { clickHandlerLayerFilter, immersive, layerProps, osmItemDetails, useSystemGeocodeAddress } from '~/stores/mapStore';
import { getNavigationSettingsOptions } from '~/stores/navigationStore';
import { peakFinderEnabled, routeSunLight, terrain3dEnabled } from '~/stores/terrainStore';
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
    SETTINGS_VALHALLA_MAX_DISTANCE_AUTO,
    SETTINGS_VALHALLA_MAX_DISTANCE_BICYCLE,
    SETTINGS_VALHALLA_MAX_DISTANCE_PEDESTRIAN,
    SETTINGS_VALHALLA_MAX_DISTANCE_TRACE,
    SETTINGS_VALHALLA_ONLINE_URL
} from '~/utils/constants';
import { DEFAULT_HIBREAK_REFRESH_DELAY } from '~/utils/screen';
import { ANDROID_30, getItemsDataFolder, getSavedMBTilesDir } from '~/utils/utils';
import { imperial, unitsSettings } from '~/variables';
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

const dataPathsAvailable = __ANDROID__ && !PLAY_STORE_BUILD && ANDROID_30;
const mbtilesPathAvailable = dataPathsAvailable || __CATALYST__;

const DAY_SECONDS = 24 * 60 * 60;
const networkCacheDurations = () => [
    { value: 7 * DAY_SECONDS, title: lc('network_cache_week') },
    { value: 30 * DAY_SECONDS, title: lc('network_cache_month') },
    { value: DEFAULT_NETWORK_CACHE_MAX_AGE, title: lc('network_cache_months_2') },
    { value: 180 * DAY_SECONDS, title: lc('network_cache_months_6') }
];

export function getSubSettings(id: string, geoHandler?: GeoHandler): any[] {
    // the page of one route analysis feature, opened from its row or from its lens' menu
    if (id?.startsWith(ROUTE_FEATURE_PAGE)) {
        return (
            get(allRouteFeatures)
                .find((feature) => feature.id === id.slice(ROUTE_FEATURE_PAGE.length))
                ?.settings?.() ?? []
        ).map(sharedSettingItem);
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
                },
                storeSlider(uiContrastBoost, lc('ui_contrast_boost'), 1, 3, 0.05, (value: number) => value.toFixed(2), lc('ui_contrast_boost_desc'))
            ];
        case 'units':
            return [
                {
                    type: 'switch',
                    id: SETTINGS_IMPERIAL,
                    title: lc('imperial_units'),
                    description: lc('imperial_units_desc'),
                    value: get(imperial)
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
                    currentValue: () => unitsSettings[family] ?? (get(imperial) ? DEFAULT_IMPERIAL_UINTS : DEFAULT_METRIC_UINTS)[family],
                    rightValue: () => unitsSettings[family] ?? (get(imperial) ? DEFAULT_IMPERIAL_UINTS : DEFAULT_METRIC_UINTS)[family],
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
                    value: get(osmItemDetails),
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
                              value: get(immersive),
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
                    value: get(useSystemGeocodeAddress),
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
                            ? {
                                  type: 'featureswitch',
                                  key: feature.setting.title(),
                                  title: feature.setting.title(),
                                  store: feature.setting.store,
                                  value: get(feature.setting.store),
                                  page: ROUTE_FEATURE_PAGE + feature.id
                              }
                            : storeSwitch(feature.setting.store, feature.setting.title())
                    )
            ];
        case 'terrain_3d':
            return [
                { ...storeSwitch(terrain3dEnabled, lc('terrain_3d'), lc('terrain_3d_settings')), icon: 'ph-cube' },
                ...terrain3dSettingRows(undefined, get(routeSunLight) !== null)
                    .map(sharedSettingItem)
                    .filter(Boolean)
            ];
        case 'peak_finder':
            return [{ ...storeSwitch(peakFinderEnabled, lc('peak_finder'), lc('peak_finder_settings')), icon: 'ph-mountains' }, ...peakFinderSettingRows().map(sharedSettingItem).filter(Boolean)];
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
                    description: () => get(clickHandlerLayerFilter),
                    currentValue: () => get(clickHandlerLayerFilter),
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
        case 'api_keys': {
            const customLayers = getMapContext().mapModule('customLayers');
            return Object.keys(customLayers.tokenKeys).map((token) => ({
                id: 'token',
                token,
                value: customLayers.tokenKeys[token]
            }));
        }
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
