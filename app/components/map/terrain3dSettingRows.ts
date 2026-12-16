import type { PeakFinderSettingRow as SettingRow } from '~/components/peaks/peakFinderSettingRows';
import { formatDistance } from '~/helpers/formatter';
import { lc } from '~/helpers/locale';
import {
    terrain3dTilt,
    terrainAutoFlattenByTilt,
    terrainCameraClearance,
    terrainDrapeCacheSize,
    terrainDrapeResolution,
    terrainExaggeration,
    terrainFlattenModeFull,
    terrainFog,
    terrainFogVerticalEnd,
    terrainFogVerticalStart,
    terrainLighting,
    terrainMaxZoom,
    terrainMeshResolution,
    terrainNodeResolution,
    terrainShadowCascades,
    terrainShadowCasterMargin,
    terrainShadowDistance,
    terrainShadowMapSize,
    terrainShadowSoftness,
    terrainShadowStrength,
    terrainShadows,
    terrainCelestial,
    terrainSky,
    terrainStars,
    terrainSunAltitude,
    terrainSunAzimuth,
    terrainSwitchDuration,
    terrainTouchMode,
    terrainViewDistanceFactor,
    terrainViewDistanceMax,
    terrainViewDistanceMetres
} from '~/stores/terrainStore';

const touchModes = [
    { value: 'classic', title: lc('touch_mode_classic') },
    { value: 'look', title: lc('touch_mode_look') },
    { value: 'fps', title: lc('touch_mode_fps') }
];

const section = (title: string): SettingRow => ({ type: 'sectionheader', title });
const header = (title: string) => title.toUpperCase();
const degrees = (value: number) => `${Math.round(value)}°`;

export type Terrain3DTabId = 'relief' | 'quality' | 'camera' | 'atmosphere' | 'light';

export interface Terrain3DTab {
    id: Terrain3DTabId;
    /** the locale key: the tab's title, and its section header on the settings screen */
    title: string;
    icon: string;
    /** the filled glyph of the chosen tab */
    activeIcon: string;
}

export const TERRAIN_3D_TABS: Terrain3DTab[] = [
    { id: 'relief', title: 'terrain_3d_relief', icon: 'ph-mountains', activeIcon: 'phf-mountains' },
    { id: 'quality', title: 'terrain_3d_quality', icon: 'ph-gauge', activeIcon: 'phf-gauge' },
    { id: 'camera', title: 'terrain_3d_camera', icon: 'ph-video-camera', activeIcon: 'phf-video-camera' },
    { id: 'atmosphere', title: 'terrain_3d_atmosphere', icon: 'ph-cloud-fog', activeIcon: 'phf-cloud-fog' },
    { id: 'light', title: 'terrain_3d_light', icon: 'ph-sun', activeIcon: 'phf-sun' }
];

export interface Terrain3DShow {
    lighting: boolean;
    shadows: boolean;
    /** The celestial look is on: the sun is the time's, so the sun's own knobs are left out; its time and stars are shown. Unset: all of it, as the settings screen lists. */
    celestial?: boolean;
}

/**
 * The rows of one tab of the `Terrain3DSettings` sheet. `show` hides the sun/shadow knobs while lighting/shadows are
 * off. `locked`: the route sun mode lights the map, so the switches and the sun are left out, with a word on why.
 */
export function terrain3dTabRows(tab: Terrain3DTabId, show: Terrain3DShow = { lighting: true, shadows: true }, locked = false): SettingRow[] {
    switch (tab) {
        case 'relief':
            return [
                { type: 'slider', store: terrainExaggeration, title: lc('exageration'), min: 0.5, max: 3, step: 0.05, format: (value) => `${value.toFixed(2)}×` },
                {
                    type: 'slider',
                    store: terrainMaxZoom,
                    title: lc('terrain_zoom_cap'),
                    description: lc('terrain_zoom_cap_3d_desc'),
                    // 0 is not a zoom but the SDK's own distance rule
                    min: 0,
                    max: 17,
                    step: 1,
                    format: (value) => (value === 0 ? lc('auto') : `z${Math.round(value)}`)
                },
                { type: 'slider', store: terrainViewDistanceFactor, title: lc('view_distance_factor'), min: 0.5, max: 6, step: 0.1, format: (value) => `${value.toFixed(1)}×` },
                {
                    type: 'slider',
                    store: terrainViewDistanceMetres,
                    title: lc('viewing_distance'),
                    description: lc('viewing_distance_desc'),
                    min: 0,
                    max: 400000,
                    step: 10000,
                    format: (value) => (value === 0 ? lc('no_limit') : formatDistance(value))
                },
                {
                    type: 'slider',
                    store: terrainViewDistanceMax,
                    title: lc('viewing_distance_max'),
                    description: lc('viewing_distance_max_desc'),
                    min: 0,
                    max: 400000,
                    step: 5000,
                    format: (value) => (value === 0 ? lc('no_limit') : formatDistance(value))
                }
            ];
        case 'quality':
            return [
                { type: 'slider', store: terrainMeshResolution, title: lc('mesh_resolution'), min: 16, max: 256, step: 16, format: (value) => String(Math.round(value)) },
                {
                    type: 'slider',
                    store: terrainNodeResolution,
                    title: lc('node_resolution'),
                    description: lc('node_resolution_desc'),
                    min: 0,
                    max: 256,
                    step: 16,
                    format: (value) => (value <= 0 ? lc('follow_mesh') : String(Math.round(value)))
                },
                {
                    type: 'slider',
                    store: terrainDrapeResolution,
                    title: lc('drape_resolution'),
                    description: lc('drape_resolution_desc'),
                    // 0 is not a resolution but the AUTOMATIC one, and the SDK clamps anything else to [128, 2048]
                    min: 0,
                    max: 2048,
                    step: 128,
                    format: (value) => (value === 0 ? lc('auto') : `${Math.round(value)} px`)
                },
                {
                    type: 'slider',
                    store: terrainDrapeCacheSize,
                    title: lc('drape_cache_size'),
                    description: lc('drape_cache_size_desc'),
                    // 0 (default) follows the drape resolution: the cache must hold two covers at that
                    // per-tile cost or it evicts every frame
                    min: 0,
                    max: 512,
                    step: 32,
                    format: (value) => (value === 0 ? lc('auto') : `${Math.round(value)} MB`)
                },
                { type: 'switch', store: terrainFlattenModeFull, title: lc('threed_flatten_mode_full'), description: lc('threed_flatten_mode_full_desc') }
            ];
        case 'camera':
            return [
                { type: 'slider', store: terrain3dTilt, title: lc('threed_tilt'), min: 5, max: 80, step: 1, format: degrees },
                { type: 'slider', store: terrainSwitchDuration, title: lc('switch_duration'), min: 0, max: 6, step: 0.1, format: (value) => `${value.toFixed(1)} s` },
                { type: 'switch', store: terrainAutoFlattenByTilt, title: lc('auto_3d_by_tilt'), description: lc('auto_3d_by_tilt_desc') },
                { type: 'segment', store: terrainTouchMode, title: lc('touch_mode'), description: lc('touch_mode_desc'), options: touchModes },
                { type: 'slider', store: terrainCameraClearance, title: lc('camera_clearance'), min: 0, max: 400, step: 1, format: (value) => `${Math.round(value)} m` }
            ];
        case 'atmosphere':
            return [
                { type: 'switch', store: terrainCelestial, title: lc('terrain_celestial'), description: lc('terrain_celestial_desc') },
                ...(show.celestial === false
                    ? []
                    : ([
                          { type: 'suntime', title: lc('sky_time') },
                          { type: 'switch', store: terrainStars, title: lc('stars') }
                      ] as SettingRow[])),
                { type: 'switch', store: terrainSky, title: lc('sky') },
                { type: 'switch', store: terrainFog, title: lc('fog'), description: lc('terrain_fog_desc') },
                { type: 'slider', store: terrainFogVerticalStart, title: lc('fog_vertical_start'), description: lc('fog_vertical_start_desc'), min: 0, max: 4000, step: 100, format: formatDistance },
                { type: 'slider', store: terrainFogVerticalEnd, title: lc('fog_vertical_end'), description: lc('fog_vertical_end_desc'), min: 0, max: 6000, step: 100, format: formatDistance }
            ];
        case 'light': {
            const lockedNote: SettingRow = { type: 'sectionheader', title: lc('sun_mode_locked') };
            const celestialNote: SettingRow = { type: 'sectionheader', title: lc('terrain_celestial_light') };
            const lightingSwitch: SettingRow = { type: 'switch', store: terrainLighting, title: lc('terrain_lighting'), description: lc('terrain_lighting_desc') };
            const shadowsSwitch: SettingRow = { type: 'switch', store: terrainShadows, title: lc('shadows'), description: lc('shadows_desc') };
            return [
                ...(locked ? [lockedNote] : show.celestial ? [celestialNote] : [lightingSwitch]),
                ...(show.lighting && !locked && !show.celestial
                    ? ([
                          { type: 'slider', store: terrainSunAzimuth, title: lc('sun_azimuth'), description: lc('sun_azimuth_desc'), min: 0, max: 360, step: 1, format: degrees },
                          { type: 'slider', store: terrainSunAltitude, title: lc('sun_altitude'), description: lc('sun_altitude_desc'), min: 0, max: 90, step: 1, format: degrees }
                      ] as SettingRow[])
                    : []),
                ...(locked ? [] : [shadowsSwitch]),
                ...(show.shadows
                    ? ([
                          {
                              type: 'slider',
                              store: terrainShadowStrength,
                              title: lc('shadow_strength'),
                              description: lc('shadow_strength_desc'),
                              min: 0,
                              max: 5,
                              step: 0.1,
                              format: (value) => value.toFixed(1)
                          },
                          {
                              type: 'slider',
                              store: terrainShadowDistance,
                              title: lc('shadow_distance'),
                              description: lc('shadow_distance_desc'),
                              min: 0,
                              max: 12,
                              step: 0.5,
                              format: (value) => (value === 0 ? lc('auto') : `${value.toFixed(1)}×`)
                          },
                          {
                              type: 'slider',
                              store: terrainShadowMapSize,
                              title: lc('shadow_map_size'),
                              description: lc('shadow_map_size_desc'),
                              min: 256,
                              max: 4096,
                              step: 256,
                              format: (value) => `${Math.round(value)} px`
                          },
                          {
                              type: 'slider',
                              store: terrainShadowCascades,
                              title: lc('shadow_cascades'),
                              description: lc('shadow_cascades_desc'),
                              min: 1,
                              max: 4,
                              step: 1,
                              format: (value) => String(Math.round(value))
                          },
                          {
                              type: 'slider',
                              store: terrainShadowSoftness,
                              title: lc('shadow_softness'),
                              description: lc('shadow_softness_desc'),
                              min: 0,
                              max: 8,
                              step: 0.5,
                              format: (value) => value.toFixed(1)
                          },
                          {
                              type: 'slider',
                              store: terrainShadowCasterMargin,
                              title: lc('shadow_caster_margin'),
                              description: lc('shadow_caster_margin_desc'),
                              min: 0,
                              max: 8,
                              step: 1,
                              format: (value) => String(Math.round(value))
                          }
                      ] as SettingRow[])
                    : [])
            ];
        }
    }
}

/** Every tab one after the other, each under its header: the settings screen's list. */
export function terrain3dSettingRows(show: Terrain3DShow = { lighting: true, shadows: true }, locked = false): SettingRow[] {
    return TERRAIN_3D_TABS.flatMap((tab) => [section(header(lc(tab.title))), ...terrain3dTabRows(tab.id, show, locked)]);
}
