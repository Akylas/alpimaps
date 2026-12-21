import { showError } from '@shared/utils/showError';
import { get } from 'svelte/store';
import { type SourceItem, panoramaImagery } from '~/mapModules/CustomLayersModule';
import { getMapContext } from '~/mapModules/MapModule';
import { TO_RADIANS, arGeometry, effectiveZoom } from '~/mapModules/features/peakFinderGeometry';
import { skyMoment } from '~/mapModules/features/peakFinderCelestial';
import { refreshStaticPeaks } from '~/mapModules/features/peakFinderPeaks';
import { camera, isRealistic, session, terrain, viewDistanceMetres } from '~/mapModules/features/peakFinderSession';
import { NO_SKY_BITMAP, applyCelestialSky, argb, resetShaderSky } from '~/mapModules/terrain/atmosphere';
import { PEAKFINDER_LOOK, RELIEF_DEFAULTS, RELIEF_SURFACE_SHADER, reliefPalette, reliefSilhouetteShader } from '~/mapModules/terrain/reliefShaders';
import { skyAt } from '~/mapModules/terrain/skyShaders';
import {
    isPeakFinderDark,
    peakFinderArActive,
    peakFinderArHorizonBoost,
    peakFinderArOutlineWidth,
    peakFinderDrapeCacheSize,
    peakFinderFog,
    peakFinderFogDistance,
    peakFinderHillshade,
    peakFinderHorizonBoost,
    peakFinderOutlineWidth,
    peakFinderShadowStrength,
    peakFinderShadows,
    peakFinderSky,
    peakFinderSource,
    peakFinderStars,
    peakFinderSun,
    peakFinderTileCoarsening,
    peakFinderTileLodFactor,
    terrainDrapeResolution,
    terrainShadowCascades,
    terrainShadowCasterMargin,
    terrainShadowDistance,
    terrainShadowMapSize,
    terrainShadowSoftness,
    terrainSunAltitude,
    terrainSunAzimuth
} from '~/stores/terrainStore';
import { sunPositionAt } from '~/utils/astronomy/sun';

const EFFECT_ID = 'relief_outline';

let effect = null;
let effectVariant = '';
/** The realistic look's imagery on the panorama, and the provider id it was built for. */
let imagery: SourceItem = null;
let imageryId: string = null;
/** Serialises the builds: each awaits a source, and two at once would race on the layer's id. */
let imageryLoad = Promise.resolve();
/** The panorama carries settings only the realistic look writes, so the relief look has them to put back. */
let realisticApplied = false;

function palette() {
    return reliefPalette(isPeakFinderDark());
}

/**
 * The SDK measures its distances in Mercator metres, which stretch by 1/cos(latitude): 150 km reaches 106 km
 * of ground at Grenoble, short of Mont Blanc (114 km). The realistic look asks for true metres. The relief
 * look keeps the raw number it was tuned with.
 */
export function terrainViewDistance() {
    const metres = viewDistanceMetres();
    const latitude = (session.viewpoint ?? session.entryPosition)?.lat;
    if (!isRealistic() || !Number.isFinite(latitude)) {
        return metres;
    }
    return metres / Math.max(0.2, Math.cos(latitude * TO_RADIANS));
}

export function applyViewDistance() {
    const distance = terrainViewDistance();
    terrain().apply({ viewDistance: distance, viewDistanceMax: distance });
    DEV_LOG && console.log('peakFinder: view distance', viewDistanceMetres(), 'm asked,', Math.round(distance), 'm to the SDK');
    // It sizes the collected disc as well as the ground, so the set has to be re-cut to match.
    refreshStaticPeaks();
}

/**
 * Always writes every parameter, zeroes included: an effect keeps its last values. Applied with the field
 * of view: the render is wider than the screen and the warp brings it back.
 */
export function applyLensCorrection() {
    if (!effect) {
        return;
    }
    const width = session.panoramaView?.getMeasuredWidth() ?? 0;
    const height = session.panoramaView?.getMeasuredHeight() ?? 0;
    const geometry = width > 0 && height > 0 ? arGeometry(width / height) : null;
    const distortion = geometry?.distortion;
    effect.apply({
        'floatParams.uDistortK1': distortion?.k1 ?? 0,
        'floatParams.uDistortK2': distortion?.k2 ?? 0,
        'floatParams.uDistortK3': distortion?.k3 ?? 0,
        'floatParams.uDistortP1': distortion?.p1 ?? 0,
        'floatParams.uDistortP2': distortion?.p2 ?? 0,
        'floatParams.uDistortCenterX': distortion?.centerX ?? 0,
        'floatParams.uDistortCenterY': distortion?.centerY ?? 0,
        // 1 when there is no warp: these are divisors (never read then)
        'floatParams.uDistortScreenTanX': geometry?.screenTan[0] ?? 1,
        'floatParams.uDistortScreenTanY': geometry?.screenTan[1] ?? 1,
        'floatParams.uDistortRenderTanX': geometry?.renderTan[0] ?? 1,
        'floatParams.uDistortRenderTanY': geometry?.renderTan[1] ?? 1,
        'floatParams.uDistortRotate': geometry?.rotated ? 1 : 0
    } as never);
}

export function applyReliefSurface() {
    if (!session.panorama || isRealistic()) {
        return;
    }
    const colors = palette();
    // no surface shader in AR (the ground is the camera preview); the ridge lines still come from the
    // post-process effect off the terrain depth
    terrain().apply({
        surfaceShaderSource: get(peakFinderArActive) ? '' : RELIEF_SURFACE_SHADER,
        'surfaceColorParams.uPaperColor': colors.paper,
        'surfaceColorParams.uShadeColor': colors.shade,
        'surfaceParams.uRidgeInkStrength': PEAKFINDER_LOOK.ridgeInk,
        'surfaceParams.uSlopeShade': 0,
        'surfaceParams.uShadeStrength': 0,
        'surfaceParams.uAmbient': PEAKFINDER_LOOK.ambient,
        'surfaceParams.uInkCap': PEAKFINDER_LOOK.inkCap,
        'surfaceParams.uHillshade': get(peakFinderHillshade)
    } as never);
}

/** The post-process effect rides on the renderer; null takes it off. */
function attachEffect(value: unknown) {
    session.panorama
        ?.camera()
        .renderer()
        .set('postProcessEffect', (value ?? null) as never);
}

export function dropEffect() {
    attachEffect(null);
    effect?.destroy();
    effect = null;
    effectVariant = '';
}

/** Silhouettes (operator 2) and the skyline stroke. */
export function applyReliefOutline() {
    if (!session.panoramaView || isRealistic()) {
        return;
    }
    const colors = palette();
    // The shader is COMPILED for what it draws - see reliefSilhouetteShader - so AR and a line wider
    // than a pixel each want their own.
    const ar = get(peakFinderArActive);
    // AR's own widths when set, 0 falling back to the panorama's.
    const outlineWidth = (ar && get(peakFinderArOutlineWidth)) || get(peakFinderOutlineWidth);
    const rings = Math.min(3, Math.max(0, Math.ceil(outlineWidth) - 1));
    const variant = `${ar ? 'ar' : 'view'}.${rings}`;
    if (!effect || effectVariant !== variant) {
        const previous = effect;
        effect = session.panorama.object('effect', `${EFFECT_ID}.${variant}`, {
            type: 'postprocess',
            name: `${EFFECT_ID}.${variant}`,
            fragmentShader: reliefSilhouetteShader({ ar, rings }),
            terrainDepthRequired: true
        } as never) as never;
        effectVariant = variant;
        if (previous) {
            // the new one is attached below, so the old id can go
            previous.destroy();
        }
    }
    const skylineWidth = (ar && get(peakFinderArHorizonBoost)) || get(peakFinderHorizonBoost);
    effect.apply({
        'floatParams.uOperator': 2,
        'floatParams.uIntensity': PEAKFINDER_LOOK.silhouetteInk,
        'floatParams.uOutlineWidth': outlineWidth,
        'floatParams.uOutlineGain': PEAKFINDER_LOOK.silhouetteGain,
        'floatParams.uOutlinePower': 1,
        'floatParams.uOutlineFloor': PEAKFINDER_LOOK.silhouetteFloor,
        'floatParams.uOutlineCeiling': 1,
        'floatParams.uInkSky': 0,
        'floatParams.uHorizonBoost': skylineWidth > 0 ? PEAKFINDER_LOOK.skylineInk : 0,
        'floatParams.uHorizonWidth': Math.max(skylineWidth, 1),
        // The outline effect's uFar is in INTERNAL units and its depth range is in metres.
        'floatParams.uMetersPerUnit': RELIEF_DEFAULTS.metersPerUnit,
        // AR draws the ink alone, over the camera preview — see the shader's own note.
        'floatParams.uTransparent': get(peakFinderArActive) ? 1 : 0,
        'colorParams.uInkColor': colors.ink
    } as never);
    applyLensCorrection();
    attachEffect(effect);
}

/**
 * No sky: the sky shader, the legacy sky bitmap (off via transparent `skyColor`) and the background plane
 * (off via null `backgroundBitmap`) must all be off, each leaves a band. Needs no terrain, so it runs first.
 */
export function applyBackground() {
    session.panorama?.apply({
        skyColor: NO_SKY_BITMAP,
        backgroundBitmap: null,
        clearColor: get(peakFinderArActive) ? 0 : argb(palette().paper)
    });
}

/** Where the haze starts, as a fraction of where it is total. */
const PANORAMA_FOG_START = 0.15;
/** A mid earth tone: unpainted ground in the realistic look must not read as the white of the fog. */
const PANORAMA_GROUND_COLOR = '#76796a';

export function applyAtmosphere() {
    if (!session.panorama) {
        return;
    }
    if (isRealistic()) {
        applyRealisticAtmosphere();
        return;
    }
    resetShaderSky(session.panorama);
    session.panorama.sky({ type: 'sky' }).set('enabled', false);
    session.panorama.fog({ type: 'fog' }).set('enabled', false);
    applyBackground();
    terrain().set('backgroundColor', get(peakFinderArActive) ? 0 : argb(palette().paper));
}

/**
 * The shader sky and the haze; no sky leaves the fog colour as the clear colour. In AR the sky is the
 * camera preview (a clear colour of 0), so the shader sky stays off.
 */
function applyRealisticAtmosphere() {
    const ar = get(peakFinderArActive);
    // A first person camera's fog range is of the view distance (SDK): the slider's fraction of it is fully fogged,
    // so the cut at the far clip is hidden whatever the eye looks at.
    const fogEnd = get(peakFinderFogDistance);
    // uniform over altitude: the point is to hide the ground's cut, high ground included
    const haze = applyCelestialSky(session.panorama, {
        sunAltitude: panoramaSun().altitude,
        sky: get(peakFinderSky) && !ar,
        fog: get(peakFinderFog),
        rangeStart: fogEnd * PANORAMA_FOG_START,
        rangeEnd: fogEnd,
        verticalRangeStart: 0,
        verticalRangeEnd: 0,
        // the star layer replaces the sky shader's stars
        starLayer: get(peakFinderStars),
        // the sun layer draws the disc
        sunLayer: get(peakFinderSun)
    });
    session.panorama.apply({ skyColor: NO_SKY_BITMAP, backgroundBitmap: null, clearColor: ar ? 0 : haze });
    // What an imagery tile not baked yet (or a ground with no elevation) shows: the fog's white read as holes.
    terrain().set('backgroundColor', ar ? 0 : argb(PANORAMA_GROUND_COLOR));
}

/**
 * The real sun at the chosen moment: the realistic look is lit by it at any height and always follows the chosen
 * moment, the sun overlay or not. The relief look uses it while it is up and the overlay is on, else the 3D mode's.
 * Overrides the style's sun. The relief look has no shadows: the surface shader draws all the light.
 */
const LIT_BY_THE_SUN_ABOVE = 2;
const PANORAMA_SHADOW_MAP_SIZE = 2048;
const PANORAMA_SHADOW_CASCADES = 1;
function panoramaSun() {
    let azimuth = get(terrainSunAzimuth);
    let altitude = get(terrainSunAltitude);
    const eye = session.viewpoint ?? session.entryPosition;
    if ((isRealistic() || get(peakFinderSun)) && eye) {
        const sun = sunPositionAt(skyMoment(), eye);
        if (isRealistic() || sun.altitude > LIT_BY_THE_SUN_ABOVE) {
            azimuth = sun.azimuth;
            altitude = sun.altitude;
        }
    }
    return { azimuth, altitude };
}

const DAY_LIGHT = (() => {
    const day = skyAt(90);
    return { sunColor: day.sunColor, sunIntensity: day.sunIntensity, ambientColor: day.ambientColor, ambientIntensity: day.ambientIntensity };
})();

export function applySun() {
    const { altitude: sunAltitude, azimuth: sunAzimuth } = panoramaSun();
    const realistic = isRealistic();
    // the ground's light goes with the sky: warm at a low sun, the sky's own cool light once it has set
    const look = skyAt(sunAltitude);
    session.panorama?.light({ type: 'light' }).apply(
        realistic
            ? {
                  sunOverridingStyle: true,
                  terrainLightingEnabled: true,
                  sunAzimuth,
                  sunAltitude,
                  sunColor: look.sunColor,
                  sunIntensity: look.sunIntensity,
                  ambientColor: look.ambientColor,
                  ambientIntensity: look.ambientIntensity,
                  // strength is where shadows OFF lives: `LightOptions` has no shadow switch
                  shadowStrength: get(peakFinderShadows) ? get(peakFinderShadowStrength) : 0,
                  shadowDistance: get(terrainShadowDistance),
                  shadowMapSize: Math.min(get(terrainShadowMapSize), PANORAMA_SHADOW_MAP_SIZE),
                  // one caster pass: a second cascade doubles it for a view that is mostly far ground
                  shadowCascades: Math.min(get(terrainShadowCascades), PANORAMA_SHADOW_CASCADES),
                  shadowSoftness: get(terrainShadowSoftness),
                  shadowCasterMargin: get(terrainShadowCasterMargin)
              }
            : {
                  sunOverridingStyle: true,
                  sunAzimuth,
                  sunAltitude,
                  // the day light, which the realistic look may have left dimmed
                  ...DAY_LIGHT,
                  shadowStrength: 0
              }
    );
    // the sky follows the sun's altitude
    if (realistic && session.panorama) {
        applyRealisticAtmosphere();
    }
}

/** The ground the look draws: ink and paper from the surface shader, or the imagery draped and lit. */
export function applyLook() {
    if (!session.panorama) {
        return;
    }
    if (isRealistic()) {
        // once: rewriting the drape's size on a palette change would flush its cache
        if (!realisticApplied) {
            applyRealisticTerrain();
        }
        dropEffect();
        terrain().set('surfaceShaderSource', '');
    } else {
        if (realisticApplied) {
            restoreReliefTerrain();
        }
        applyReliefSurface();
        applyReliefOutline();
    }
    applyAtmosphere();
    applySun();
}

/** A look change on a running panorama: the first frame's `applyLook` plus what needs the map up. */
export function changeLook() {
    applyLook();
    applyViewDistance();
    applyImagery();
}

/** The relief look paints the ground itself, which is why it needs none of these. */
function applyRealisticTerrain() {
    realisticApplied = true;
    terrain().apply({
        drapeFillsEnabled: true,
        drapeLinesEnabled: false,
        sharedGroundEnabled: true,
        seamlessTileEdgesEnabled: true,
        drapeResolution: panoramaDrapeResolution(),
        // always WITH the resolution: a fixed one isn't sized against the cache (see `resolveDrapeCacheSize`)
        drapeCacheSize: get(peakFinderDrapeCacheSize)
    });
    session.panorama.set('tileLODFactor', get(peakFinderTileLodFactor));
}

/**
 * Not the map's 1024: the imagery is 256 px tiles, so 512 loses nothing, and the cover is hundreds of leaves
 * where the map's is a few dozen (4 MB each at 1024 is the 3.4 GB the first run reached).
 */
const PANORAMA_DRAPE_RESOLUTION = 512;
/** The SDK's own `tileLODFactor` default, put back when the look leaves realistic. */
const SDK_TILE_LOD_FACTOR = 0.5;

function panoramaDrapeResolution() {
    const setting = get(terrainDrapeResolution);
    return setting > 0 ? Math.min(setting, PANORAMA_DRAPE_RESOLUTION) : PANORAMA_DRAPE_RESOLUTION;
}

/**
 * The SDK floors a vector layer's tile zoom at (camera zoom - coarsening), and a first-person camera takes its
 * zoom from the ground it looks at: 14 at the horizon, 21+ looking down. Left alone, the floor follows it and
 * the whole viewing disc is cut into hundreds of fine tiles (954 drape leaves in the first run). The coarsening
 * is raised with the zoom to hold the floor where the opening view put it. The imagery is out of it: its
 * tile zoom follows the distance alone.
 */
let appliedCoarsening = -1;
export function applyTileCoarsening() {
    if (!session.panorama) {
        return;
    }
    const base = get(peakFinderTileCoarsening);
    const cameraZoom = camera()?.zoom();
    const coarsening = Number.isFinite(cameraZoom) ? Math.max(base, Math.ceil(cameraZoom - (effectiveZoom() - base))) : base;
    if (coarsening === appliedCoarsening) {
        return;
    }
    appliedCoarsening = coarsening;
    try {
        terrain()?.set('maxTileZoomCoarsening', coarsening);
    } catch (error) {
        // a move can land before the terrain exists or after it is gone: the next one sets it
        if (!String(error?.message).includes('NULL_OBJECT')) {
            throw error;
        }
        appliedCoarsening = -1;
        return;
    }
    DEV_LOG && console.log('peakFinder: tile coarsening', coarsening, 'at camera zoom', cameraZoom);
}

function restoreReliefTerrain() {
    realisticApplied = false;
    terrain().apply({ drapeFillsEnabled: false, drapeLinesEnabled: false, sharedGroundEnabled: false, seamlessTileEdgesEnabled: false });
    session.panorama.set('tileLODFactor', SDK_TILE_LOD_FACTOR);
    session.panorama.light({ type: 'light' }).set('terrainLightingEnabled', false);
}

/** Under the summit layer, on its own cache: the live map's hybrid imagery is another map's. */
export function applyImagery() {
    imageryLoad = imageryLoad.then(syncImagery).catch(showError);
}

async function syncImagery() {
    const map = session.panorama;
    if (!map) {
        return;
    }
    const wanted = isRealistic() ? get(peakFinderSource) : null;
    if (wanted === imageryId) {
        return;
    }
    if (!wanted) {
        dropImagery();
        return;
    }
    // built before the current one goes: a refused token keeps the current one
    const item = await getMapContext().mapModule('customLayers').createPanoramaImagery(map, wanted);
    if (!item) {
        return;
    }
    // the map went, or the choice changed again meanwhile: the call that changed it queued its own sync
    if (session.panorama !== map || !isRealistic() || get(peakFinderSource) !== wanted) {
        try {
            item.layer.destroy();
        } catch (error) {
            DEV_LOG && console.log('peakFinder: could not release a stale imagery layer', error);
        }
        return;
    }
    dropImagery();
    map.layers().insert(0, item.layer);
    imagery = item;
    imageryId = wanted;
    panoramaImagery.set(item);
}

function dropImagery() {
    const layer = imagery?.layer;
    if (layer) {
        session.panorama?.removeLayer(layer);
        layer.destroy();
    }
    imagery = null;
    imageryId = null;
    panoramaImagery.set(null);
}

export function resetTileCoarsening() {
    appliedCoarsening = -1;
}

/** The imagery goes with the cleared layers and the map: the item is dropped, not destroyed twice. */
export function forgetLook() {
    imagery = null;
    imageryId = null;
    realisticApplied = false;
    resetTileCoarsening();
}
