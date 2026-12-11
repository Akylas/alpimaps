import type { MassifMap } from '@nativescript-community/ui-massifmaps/api';
import { Color } from '@nativescript/core';
import { isEInk } from '~/helpers/theme';
import { lightAt, panoramaSkyShader, skyAt } from '~/mapModules/terrain/skyShaders';
import { TERRAIN_FOG, TERRAIN_FOG_EINK } from '~/stores/terrainStore';

// The sky and the fog of a map, shared by the 3D mode (flat constants, or the celestial look) and the peak finder's
// panorama, which has a map of its own: the same calls, so the two look alike.

/**
 * Transparent is the only sky colour meaning "no legacy sky band": any other value is the top of a
 * gradient from the style background, which is dithered noise on e-ink.
 */
export const NO_SKY_BITMAP = 0;

export function argb(color: string) {
    return new Color(color).argb;
}

export interface SkyAndFog {
    sky: boolean;
    fog: boolean;
    /** Multiples of the camera-to-focus distance, not metres. */
    rangeStart: number;
    rangeEnd: number;
    verticalRangeStart: number;
    verticalRangeEnd: number;
    /** How far up the sky the fog reaches: the flat fog's by default. */
    horizonBlend?: number;
    /** Instead of the 3D mode's: written in this same call, or a frame drawn between two writes shows the wrong ones. */
    colors?: { color: number; highColor: number; spaceColor: number; starIntensity: number };
}

/** The sky shader and the fog of any map: the 3D mode and the panorama share the colours and the e-ink rule (no shader sky). */
export function applySkyAndFog(map: MassifMap, { colors, fog, horizonBlend = TERRAIN_FOG.horizonBlend, rangeEnd, rangeStart, sky, verticalRangeEnd, verticalRangeStart }: SkyAndFog) {
    map.sky({ type: 'sky' }).set('enabled', sky && !isEInk);
    // colours on the same call: `FogOptions` starts them transparent, and a fog with no alpha doesn't draw
    map.fog({ type: 'fog' }).apply({
        enabled: fog,
        rangeStart,
        rangeEnd,
        horizonBlend,
        // The altitudes the haze fades out between: what leaves a summit standing clear of it.
        verticalRangeStart,
        verticalRangeEnd,
        starIntensity: TERRAIN_FOG.starIntensity,
        color: argb(TERRAIN_FOG.color),
        highColor: argb(isEInk ? TERRAIN_FOG_EINK : TERRAIN_FOG.highColor),
        spaceColor: argb(isEInk ? TERRAIN_FOG_EINK : TERRAIN_FOG.spaceColor),
        ...colors
    });
}

/** The clouds flag each map's sky program was built with: a new source rebuilds it, so it is set once per flag. Absent: none. */
const skyShaderClouds = new WeakMap<MassifMap, boolean>();

/** The map is going away: nothing to set back, only what it was built with to forget. */
export function forgetShaderSky(map: MassifMap) {
    skyShaderClouds.delete(map);
}

/** Back to the SDK's own sky program. */
export function resetShaderSky(map: MassifMap) {
    if (skyShaderClouds.delete(map)) {
        map.sky({ type: 'sky' }).set('shaderSource', '');
    }
}

export interface CelestialSky {
    /** Degrees: the colours of the sky, the fog and the light are read off it. */
    sunAltitude: number;
    sky: boolean;
    fog: boolean;
    rangeStart: number;
    rangeEnd: number;
    verticalRangeStart: number;
    verticalRangeEnd: number;
    horizonBlend?: number;
    /** Another layer draws the stars: the sky shader's own are off, and so are its clouds, which would hide them. */
    starLayer: boolean;
    /** Another layer draws the sun: the SDK's disc would be drawn twice. */
    sunLayer: boolean;
    /** The fog takes the colours of the sky even with the sky off. */
    tintFog?: boolean;
    /** The ground is lit (the SDK lights the haze by it, as dark as the ground at night): the fog colour is given in what that comes to, the sky's own. */
    litFog?: boolean;
}

/**
 * `resolveFog` multiplies the haze by the ground's light: ambient plus the sun's direct share, tinted by the sun's colour in
 * that share. The sky's horizon colour has to land on screen as it is, or the fog is a band darker than the sky above it.
 */
function unlitFog(fog: number, sunAltitude: number) {
    // the light the SDK resolves from the day cycle's stops, not `skyAt`'s straight line between its own
    const { ambientIntensity, sunColor, sunIntensity } = lightAt(sunAltitude);
    const sunUp = Math.max(0, Math.min(1, Math.sin((sunAltitude * Math.PI) / 180)));
    const direct = Math.max(0, sunIntensity) * sunUp;
    const light = Math.max(0, Math.min(1, Math.max(0, ambientIntensity) + direct));
    const share = direct > 0 ? Math.min(1, direct / Math.max(1e-3, light)) : 0;
    const source = new Color(fog);
    const channel = (value: number, sunValue: number) => {
        const factor = light * (1 + share * (sunValue / 255 - 1));
        return Math.min(255, Math.round(value / Math.max(0.05, factor)));
    };
    return new Color(source.a, channel(source.r, sunColor[0]), channel(source.g, sunColor[1]), channel(source.b, sunColor[2])).argb;
}

/**
 * The SDK's atmosphere for the sun's altitude, over the shared fog: the haze, the upper air and the stars follow it, with
 * clouds by day. Returns the clear colour, which is the haze the ground fades into (the flat fog colour with no sky).
 */
export function applyCelestialSky(
    map: MassifMap,
    { fog, horizonBlend, litFog, rangeEnd, rangeStart, sky, starLayer, sunAltitude, sunLayer, tintFog, verticalRangeEnd, verticalRangeStart }: CelestialSky
) {
    const look = (sky || tintFog) && !isEInk ? skyAt(sunAltitude) : null;
    applySkyAndFog(map, {
        sky,
        fog,
        horizonBlend,
        rangeStart,
        rangeEnd,
        verticalRangeStart,
        verticalRangeEnd,
        colors: look && {
            color: litFog ? unlitFog(look.fog, sunAltitude) : look.fog,
            highColor: look.high,
            spaceColor: look.space,
            starIntensity: starLayer ? 0 : look.stars
        }
    });
    if (!look || !sky) {
        resetShaderSky(map);
        return look ? look.fog : argb(TERRAIN_FOG.color);
    }
    const clouds = !starLayer;
    map.sky({ type: 'sky' }).apply({
        type: 'SKY_TYPE_ATMOSPHERE',
        atmosphereLuminance: look.luminance,
        // what a ray below the mathematical horizon sees where no terrain is drawn (past the view distance, or a tile
        // not there yet): the haze, not the default light blue, which shows as a band under the sky
        groundColor: look.fog,
        sunDiscEnabled: !sunLayer,
        ...(skyShaderClouds.get(map) === clouds ? {} : { shaderSource: panoramaSkyShader(clouds) })
    });
    skyShaderClouds.set(map, clouds);
    return look.fog;
}
