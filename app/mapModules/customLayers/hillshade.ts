// What the hillshade layer is drawn with: its options, the slope shader, and how the persisted settings reach the layer or the style.
import type { MassifLayer } from '@nativescript-community/ui-massifmaps/api';
import { ApplicationSettings, Color } from '@nativescript/core';
import { toDegrees, toRadians } from '~/utils/geo';
import { type LayerOption, colorOption } from './layerOptions';

export const SLOPE_STEPS = [30, 35, 40, 45];
export const SLOPE_COLORS = ['#f0e64e', '#e87639', '#ff0000', '#c18bb7'];

let SLOPE_HILLSHADE_SHADER;
export function getSlopeHillshadeShader() {
    if (!SLOPE_HILLSHADE_SHADER) {
        SLOPE_HILLSHADE_SHADER = `uniform vec4 u_shadowColor;
        uniform vec3 u_lightDir;
        vec4 applyLighting(lowp vec4 color, mediump vec3 normal, mediump vec3 surfaceNormal, mediump float intensity) {
           mediump float slope = acos(dot(normal, surfaceNormal)) *180.0 / 3.14159 * 1.2;
           ${SLOPE_STEPS.slice()
               .reverse()
               .map((step, index) => {
                   const color = new Color(SLOPE_COLORS[SLOPE_STEPS.length - 1 - index]);
                   return `if (slope >= ${step.toFixed(1)}) {return vec4(${color.r / 255}, ${color.g / 255}, ${color.b / 255}, 1.0) * 0.5; }\n`;
               })
               .join('')}
           return vec4(0, 0, 0, 0.0);
        }`;
    }
    return SLOPE_HILLSHADE_SHADER;
}
// export const RELIEF_STEPS = [-850, 50, 150, 250, 450, 925, 1850, 2775, 3700, 8700];
// export const RELIEF_COLORS = ['#22e9df', '#97e697', '#83e183', '#6edc6e', '#59d759', '#45d245', '#F0FAA0', '#E6DCAA', '#DCDCDC', '#FAFAFA', 'white'];

// let RELIEF_HILLSHADE_SHADER;
// function getReliefeHillshadeShader() {
//     if (!RELIEF_HILLSHADE_SHADER) {
//         RELIEF_HILLSHADE_SHADER = `uniform vec4 u_shadowColor;
//         uniform vec3 u_lightDir;
//         vec4 applyLighting(lowp vec4 color, mediump vec3 normal, mediump vec3 surfaceNormal, mediump float intensity) {
//            ${RELIEF_STEPS.slice()
//                .reverse()
//                .map((step, index) => {
//                    const color = new Color(RELIEF_COLORS[RELIEF_STEPS.length - 1 - index]);
//                    return `if (normal.z >= ${step.toFixed(1)}) {return vec4(${color.r / 255}, ${color.g / 255}, ${color.b / 255}, 1.0) * 0.5; }\n`;
//                })
//                .join('')}
//            return vec4(0, 0, 0, 0.0);
//         }`;
//     }
//     return RELIEF_HILLSHADE_SHADER;
// }

// the woven layer takes the options carrying a `styleParameter` from the style; a stacked one has them as layer properties
const HILLSHADE_METHODS = ['STANDARD', 'COMBINED', 'IGOR', 'MULTIDIRECTIONAL', 'BASIC'] as const;
const DEFAULT_HILLSHADE_METHOD = 'IGOR';
// the light's altitude too, which MULTIDIRECTIONAL reads (the composite writes the same 45 degrees)
export function illuminationVector(degrees: number): [number, number, number] {
    return [Math.sin(toRadians(degrees)), Math.cos(toRadians(degrees)), -Math.SQRT1_2];
}
export const HILLSHADE_OPTIONS = {
    hillshadeMethod: {
        type: 'enum',
        default: DEFAULT_HILLSHADE_METHOD,
        values: HILLSHADE_METHODS,
        styleParameter: 'hillshade_method'
    },
    illuminationDirection: {
        min: 0,
        max: 359,
        step: 1,
        default: 143,
        transform: illuminationVector,
        // the layer answers [x, y, z]; the angle must stay in 0..359, a slider throws outside its range
        transformBack: (direction: number[] | { x: number; y: number }) => {
            const east = Array.isArray(direction) ? direction[0] : direction?.x;
            const north = Array.isArray(direction) ? direction[1] : direction?.y;
            return Math.round((toDegrees(Math.atan2(east, north)) + 360) % 360) % 360;
        }
    },
    illuminationMapRotationEnabled: {
        type: 'switch',
        default: false
    },
    contrast: {
        min: 0,
        max: 1,
        step: 0.01,
        default: 0.5,
        styleParameter: 'hillshade_contrast'
    },
    heightScale: {
        min: 0,
        max: 2,
        step: 0.01,
        default: 0.2,
        styleParameter: 'hillshade_height_scale'
    },
    exaggeration: {
        min: 0,
        max: 3,
        step: 0.05,
        default: 1
    },
    zoomLevelBias: {
        min: 0,
        max: 5,
        step: 0.05,
        default: 0
    },
    // the layer only has the pair, `visibleZoomRange`
    minVisibleZoom: {
        min: 0,
        max: 24,
        step: 1,
        default: 0,
        read: (layer: MassifLayer) => layer.get('visibleZoomRange')?.[0],
        write: (layer: MassifLayer, value: number) => layer.set('visibleZoomRange', [value, layer.get('visibleZoomRange')?.[1] ?? 24])
    },
    maxVisibleZoom: {
        min: 0,
        max: 24,
        step: 1,
        default: 24,
        read: (layer: MassifLayer) => layer.get('visibleZoomRange')?.[1],
        write: (layer: MassifLayer, value: number) => layer.set('visibleZoomRange', [layer.get('visibleZoomRange')?.[0] ?? 0, value])
    },
    highlightColor: { ...colorOption, styleParameter: 'hillshade_highlight_color' },
    accentColor: { ...colorOption, styleParameter: 'hillshade_accent_color' },
    shadowColor: { ...colorOption, styleParameter: 'hillshade_shadow_color' }
} satisfies Record<string, LayerOption>;

// Unset is the style's own value: `auto` for a text parameter, a negative for a number.
export function hillshadeStyleParameters(name: string, slopeMode: boolean) {
    const options: Record<string, LayerOption> = HILLSHADE_OPTIONS;
    const parameters: Record<string, string> = {};
    for (const [key, option] of Object.entries(options)) {
        if (!option.styleParameter) {
            continue;
        }
        const text = option.type === 'color' || option.type === 'enum';
        const storageKey = `${name}_${key}`;
        if (slopeMode && key === 'heightScale') {
            parameters[option.styleParameter] = '1';
        } else if (!ApplicationSettings.hasKey(storageKey)) {
            parameters[option.styleParameter] = text ? 'auto' : '-1';
        } else {
            parameters[option.styleParameter] = text ? ApplicationSettings.getString(storageKey, '').toLowerCase() : String(ApplicationSettings.getNumber(storageKey, 0));
        }
    }
    return parameters;
}

// same `${name}_<option>` keys the options sheet writes
export function applyHillshadeSettings(layer: MassifLayer<'massif::HillshadeRasterTileLayer'>, name: string, terrainPaintEnabled: boolean, woven = false) {
    const options = HILLSHADE_OPTIONS;
    const opacity = ApplicationSettings.getNumber(`${name}_opacity`, 1);
    const tileFilterModeStr = ApplicationSettings.getString(`${name}_tileFilterMode`, 'bilinear');
    const storedMethod = ApplicationSettings.getString(`${name}_hillshadeMethod`, options.hillshadeMethod.default);
    layer.apply({
        tileFilterMode: tileFilterModeStr === 'bicubic' ? 'RASTER_TILE_FILTER_MODE_BICUBIC' : tileFilterModeStr === 'nearest' ? 'RASTER_TILE_FILTER_MODE_NEAREST' : 'RASTER_TILE_FILTER_MODE_BILINEAR',
        visibleZoomRange: [
            ApplicationSettings.getNumber(`${name}_minVisibleZoom`, options.minVisibleZoom.default),
            ApplicationSettings.getNumber(`${name}_maxVisibleZoom`, options.maxVisibleZoom.default)
        ],
        exaggeration: ApplicationSettings.getNumber(`${name}_exaggeration`, options.exaggeration.default),
        tileSubstitutionPolicy: 'TILE_SUBSTITUTION_POLICY_ALL',
        illuminationDirection: illuminationVector(ApplicationSettings.getNumber(`${name}_illuminationDirection`, options.illuminationDirection.default)),
        illuminationMapRotationEnabled: ApplicationSettings.getBoolean(`${name}_illuminationMapRotationEnabled`, options.illuminationMapRotationEnabled.default),
        opacity,
        visible: opacity !== 0
    });
    if (!woven) {
        layer.apply({
            contrast: ApplicationSettings.getNumber(`${name}_contrast`, options.contrast.default),
            heightScale: ApplicationSettings.getNumber(`${name}_heightScale`, options.heightScale.default),
            hillshadeMethod: HILLSHADE_METHODS.find((method) => method === storedMethod) ?? DEFAULT_HILLSHADE_METHOD,
            highlightColor: new Color(ApplicationSettings.getString(`${name}_highlightColor`, options.highlightColor.default)).argb,
            shadowColor: new Color(ApplicationSettings.getString(`${name}_shadowColor`, options.shadowColor.default)).argb,
            accentColor: new Color(ApplicationSettings.getString(`${name}_accentColor`, options.accentColor.default)).argb
        });
    }
    layer.set('terrainPaintEnabled', terrainPaintEnabled);
    // not part of the defaults: the layer is left at its own until the user sets one
    if (ApplicationSettings.hasKey(`${name}_zoomLevelBias`)) {
        layer.set('zoomLevelBias', ApplicationSettings.getNumber(`${name}_zoomLevelBias`, options.zoomLevelBias.default));
    }
}
