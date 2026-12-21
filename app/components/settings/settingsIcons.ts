import { UNIT_FAMILIES } from '~/helpers/units';
import {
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
export function withIcons<T extends { type?: string; icon?: string; key?: string; id?: string }>(rows: T[]): T[] {
    return rows.map((row) => {
        if (row.icon || row.type === 'header' || row.type === 'sectionheader') {
            return row;
        }
        const icon = SUB_SETTING_ICONS[row.key] || SUB_SETTING_ICONS[row.id];
        return icon ? { ...row, icon } : row;
    });
}
