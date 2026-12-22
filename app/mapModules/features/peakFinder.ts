import { showSettingsSheet } from '~/components/ui/sheetOptions';
import type { MassifMap, MassifSource, Position } from '@nativescript-community/ui-massifmaps/api';
import type { MassifMap as MassifMapView } from '@nativescript-community/ui-massifmaps/ui';
import { Screen } from '@nativescript/core';
import { showError } from '@shared/utils/showError';
import { showToast, tryCatchFunction } from '@shared/utils/ui';
import { get } from 'svelte/store';
import { lc } from '~/helpers/locale';
import { panoramaImagery } from '~/mapModules/CustomLayersModule';
import { getMapContext } from '~/mapModules/MapModule';
import { registerMapFeature } from '~/mapModules/mapFeatures';
import { registerMapModule } from '~/mapModules/registry';
import { forgetShaderSky } from '~/mapModules/terrain/atmosphere';
import { GEO_THREE, PEAKFINDER_LOOK } from '~/mapModules/terrain/reliefShaders';
import type { PeakFinderTabId } from '~/components/peaks/peakFinderSettingRows';
import { type PeakFinderSkyContext, clearSkySelection, setupSkySelection, teardownSkySelection } from '~/mapModules/features/peakFinderCelestial';
import { setupPeakFinderMoon, teardownPeakFinderMoon, updatePeakFinderMoon } from '~/mapModules/features/peakFinderMoon';
import { setupPeakFinderStars, teardownPeakFinderStars, updatePeakFinderStars } from '~/mapModules/features/peakFinderStars';
import { setupPeakFinderSun, teardownPeakFinderSun, updatePeakFinderSun } from '~/mapModules/features/peakFinderSun';
import {
    applySelectedPeak,
    buildPeaksLayer,
    checkStaticPeaks,
    forgetPeaks,
    hasDetailPeaksSource,
    hasStaticPeaksSource,
    loadStaticPeaks,
    rebuildDetailPeaks,
    rebuildPeaksLayer,
    rebuildPeaksLayerIfRowMoved,
    refreshStaticPeaks,
    resetDetailPeaksSource
} from '~/mapModules/features/peakFinderPeaks';
import {
    applyAtmosphere,
    applyBackground,
    applyImagery,
    applyLensCorrection,
    applyLook,
    applyReliefOutline,
    applyReliefSurface,
    applySun,
    applyTileCoarsening,
    applyViewDistance,
    changeLook,
    dropEffect,
    forgetLook,
    resetTileCoarsening,
    terrainViewDistance
} from '~/mapModules/features/peakFinderLook';
import type { IItem } from '~/models/Item';
import { packageService } from '~/services/PackageService';
import {
    PANORAMA_RANGE,
    isPeakFinderDark,
    peakFinderActive,
    peakFinderArActive,
    peakFinderArDark,
    peakFinderArHorizonBoost,
    peakFinderArOutlineWidth,
    peakFinderDark,
    peakFinderDetailFeatures,
    peakFinderDetailLevels,
    peakFinderDetailSource,
    peakFinderDrapeCacheSize,
    peakFinderElevation,
    peakFinderElevationCacheSize,
    peakFinderEnabled,
    peakFinderExaggeration,
    peakFinderFlyElevation,
    peakFinderFog,
    peakFinderFogDistance,
    peakFinderHeading,
    peakFinderHeadingFollowing,
    peakFinderHillshade,
    peakFinderHorizonBoost,
    peakFinderLabelAngle,
    peakFinderLabelLayout,
    peakFinderLabelMaxDistance,
    peakFinderLabelMinDistance,
    peakFinderLabelPadding,
    peakFinderLabelPersist,
    peakFinderLabelRowHeight,
    peakFinderLabelRows,
    peakFinderLabelTextSize,
    peakFinderLabelWrap,
    peakFinderLensCorrection,
    peakFinderLook,
    peakFinderMaxFieldOfView,
    peakFinderMeshCacheSize,
    peakFinderMeshResolution,
    peakFinderMinElevation,
    peakFinderOcclusion,
    peakFinderOutlineWidth,
    peakFinderPeakCount,
    peakFinderPeakMinElevation,
    peakFinderPeakZoom,
    peakFinderRealisticViewDistance,
    peakFinderScreenOrientation,
    peakFinderSelectedPeak,
    peakFinderShadowStrength,
    peakFinderShadows,
    peakFinderSky,
    skyTime,
    peakFinderSource,
    peakFinderStars,
    peakFinderStarsLabelsOnSummits,
    peakFinderStaticPeaks,
    peakFinderSun,
    peakFinderTerrainMaxZoom,
    peakFinderTileCoarsening,
    peakFinderTileLodFactor,
    peakFinderTilt,
    peakFinderViewDistance,
    peakFinderViewDistanceMetres,
    terrainCameraClearance,
    terrainSunAltitude,
    terrainSunAzimuth
} from '~/stores/terrainStore';
import type { PreviewGeometrySource } from '~/utils/cameraFov';
import { currentFieldOfViewY, effectiveZoom, setArPreview } from '~/mapModules/features/peakFinderGeometry';
import { type MapPos, bearingBetween, computeDistanceBetween, toPosition } from '~/utils/geo';
import { camera, currentEye, isRealistic, session, terrain } from '~/mapModules/features/peakFinderSession';
import { lockOrientation } from '~/utils/orientation';

// The panorama is a second map mounted over the live one (`components/peaks/PeakFinderMap.svelte`). It
// shares the live map's DEM and vector sources by handle, so their cached tiles are reused.

/** Two maps in one app must not share the `map` registry id. */
export const PANORAMA_MAP_ID = 'map.peakFinder';

/** The live map's own DEM source, shared by handle. */
let demSource: MassifSource = null;
/** Taken from the live map, so the view opens as the map looked. */
let initialRotation = 0;
/** Whether AR is what started the orientation sensors, so turning it off knows to stop them. */
let arStartedFollowing = false;

/**
 * Re-applied on every layout: a rotation changes the aspect. Written unrounded: half a degree of rounding
 * is ~1.6% of scale at a landscape AR field.
 */
function applyFieldOfView() {
    if (!session.panorama || !session.panoramaView) {
        return;
    }
    const width = session.panoramaView.getMeasuredWidth();
    const height = session.panoramaView.getMeasuredHeight();
    if (!(width > 0) || !(height > 0)) {
        return;
    }
    session.panorama.set('fieldOfViewY', currentFieldOfViewY());
    // ...and put the camera back where it was. See `zoomForFieldOfView`.
    session.panoramaView.setZoom(effectiveZoom(), 0);
    applyLensCorrection();
}

function applyLabelPadding() {
    if (!session.panorama) {
        return;
    }
    const padding = get(peakFinderLabelPadding);
    session.panorama.set('labelPadding', padding > 0 ? padding : -1);
    DEV_LOG && console.log('peakFinder: label padding set to', padding);
}

/** Capping the mesh zoom lets the height field settle, and with it the labels and the camera. */
function applyTerrainZoomCap() {
    const zoom = get(peakFinderTerrainMaxZoom);
    terrain()?.set('maxZoom', zoom);
    DEV_LOG && console.log('peakFinder: terrain mesh zoom capped at', zoom);
}

/** geo-three's terrain cut, full-resolution depth (half makes the skyline staircase) and the ridge-ink sample span. */
function applyGeoThreeTerrain() {
    terrain()?.apply({
        subdivideDistance: GEO_THREE.subdivideDistance,
        postProcessDownscale: 1,
        normalSampleDistance: PEAKFINDER_LOOK.normalSampleDistance
    });
}

/** `auto` turns with the device even when the system is locked to portrait: a panorama wants landscape. */
function screenOrientation() {
    const orientation = get(peakFinderScreenOrientation);
    return orientation === 'auto' ? 'sensor' : orientation;
}

export function isPeakFinderActive() {
    return get(peakFinderActive);
}

/** Shared by handle, not reopened, so the tiles the live map already read are in its caches. */
function findDemSource(): MassifSource {
    return packageService.hillshadeLayer?.source() ?? null;
}

/** Offline package first, else the first enabled vector layer. */
function findPeaksSource(): MassifSource {
    const local = packageService.localVectorTileLayer;
    if (local?.valid) {
        return local.source();
    }
    let found: MassifSource = null;
    getMapContext()
        .mapModule('customLayers')
        ?.customSources.some((source) => {
            if (source.layer?.is('massif::CompositeVectorTileLayer') || source.layer?.is('massif::VectorTileLayer')) {
                found = source.layer.source();
                return true;
            }
            return false;
        });
    return found;
}

/** A rotation changes the height, so the fraction: rebuilt when it moved. */
function onPanoramaLayout() {
    applyFieldOfView();
    rebuildPeaksLayerIfRowMoved();
}

/** 0 on failure: the rank is then measured from sea level rather than showing no labels. */
async function resolveEyeGroundElevation(): Promise<number> {
    const eye = currentEye() ?? session.entryPosition;
    if (!eye || !packageService.hasElevation()) {
        return 0;
    }
    try {
        const metres = await packageService.getElevation(eye);
        return isFinite(metres) ? metres : 0;
    } catch (error) {
        DEV_LOG && console.log('peakFinder: no ground elevation for the viewpoint, ranking from sea level', error);
        return 0;
    }
}

function updateViewpoint() {
    const eye = currentEye();
    if (eye) {
        session.viewpoint = eye;
    }
}

/** The label palette is style text, hence the decoder rebuild. */
function applyPalette() {
    updatePeakFinderMoon();
    updatePeakFinderStars();
    applyLook();
    rebuildPeaksLayer();
}

/**
 * Not a camera position: with terrain the renderer re-sits the focus on the ground every frame.
 * `focusLift` is added on top of the ground-following rule, so it survives.
 */
function setFocusLift(metres: number) {
    terrain()?.set('focusLift', Math.max(0, metres));
}

/** Rotation is the opposite of the heading. Kept in a store: the overlay has no map of its own. */
function publishHeading() {
    const rotation = camera()?.rotation() ?? 0;
    peakFinderHeading.set(((-rotation % 360) + 360) % 360);
}

/** On iOS `activeFormat` is the session's only once the session opens, so the field is re-read then. */
export function onArCameraOpen(preview: PreviewGeometrySource) {
    setArPreview(preview);
    applyFieldOfView();
}

export const applyViewpointElevation = tryCatchFunction(async (metres: number) => {
    setFocusLift(metres);
});

export function currentViewpointElevation(): number {
    return terrain()?.get('focusLift') ?? 0;
}

function itemPosition(item: IItem): MapPos {
    const coordinates = item.geometry['coordinates'];
    return { lat: coordinates[1], lon: coordinates[0] };
}

/** Touches no map: flipping the store mounts `PeakFinderMap.svelte`, whose map calls `setupPanorama`. */
export const enterPeakFinder = tryCatchFunction(async (item: IItem, heading?: number) => {
    if (isPeakFinderActive()) {
        return;
    }
    if (!packageService.hasElevation()) {
        // the item action is gated on this: only a DEM gone between row build and tap gets here
        showToast(lc('no_elevation_data'));
        return;
    }
    session.entryPosition = itemPosition(item);
    // Stands in until the camera is placed and `updateViewpoint` can read the eye for real.
    session.viewpoint = session.entryPosition;
    // `heading` is in degrees clockwise from north, the opposite of the camera's rotation
    initialRotation = heading === undefined ? (getMapContext().getMap()?.camera().rotation() ?? 0) : -heading;
    peakFinderSelectedPeak.set(null);
    // never on the ground: the eye inside the height field's sampling error hides the panorama
    peakFinderElevation.set(Math.max(get(peakFinderMinElevation), get(peakFinderFlyElevation)));
    lockOrientation(screenOrientation());
    peakFinderActive.set(true);
});

/** Everything is written before the camera is placed, so the first frame is already the panorama. */
export const setupPanorama = tryCatchFunction(async (map: MassifMap, view: MassifMapView) => {
    // `mapReady` can fire twice per mode (activity re-create, second mount): tear the old one down or its
    // ids collide (RESULT_BAD_HANDLE) and the panorama goes blank
    if (session.panorama && session.panorama !== map) {
        teardownPanorama();
    }
    session.panorama = map;
    session.panoramaView = view;
    if (__ANDROID__) {
        // Above the live map's surface from the start - see setMapTranslucent.
        view.mapView?.setZOrderMediaOverlay?.(true);
    }
    applyBackground();
    demSource = findDemSource();
    session.peaksSource = findPeaksSource();
    // The view is created from the store, so in principle it can arrive after the mode was left again.
    if (!session.entryPosition) {
        return;
    }
    if (!demSource) {
        showToast(lc('no_elevation_data'));
        exitPeakFinder();
        return;
    }

    // no label view-distance cut: maplibre's 5x camera-to-focus rule lands ~10 km out in a panorama.
    // Its own call: it is a property, not part of the options spec `apply` carries.
    map.set('labelViewDistance', 0);
    // map.set('debugTileBorders', true);

    applyLabelPadding();
    applyFieldOfView();
    view.on('layoutChanged', onPanoramaLayout);
    view.on('mapInteraction', onPanoramaInteraction);
    map.apply({
        // PLANAR always: the globe cost 3-7x the fill draws and disables fixed-distance normals
        // (`ensureSurfaceAttribs`), inking every LOD tile boundary. Not from a store: a stale persisted true exists.
        renderProjectionMode: 'RENDER_PROJECTION_MODE_PLANAR',
        // a negative tilt looks up past the horizon; every drag is clamped to this
        tiltRange: get(peakFinderStars) ? [-90, 90] : PANORAMA_RANGE,
        layersLabelsProcessedInReverseOrder: true,
        restrictedPanning: true,
        // In first person this is the LOOK's glide (KineticEventHandler::startLook): the view keeps
        // turning about the eye after a flick and slows to a stop.
        kineticRotation: true
    });

    // `flattened` false from the start: nothing to animate, nothing decodes twice
    map.terrain({ type: 'terrain', source: demSource.handle }).apply({
        enabled: true,
        flattened: false,
        flattenRatio: 0,
        // The rule belongs to the live map's 2D/3D button; a panorama is never anything but 3D.
        autoFlattenTilt: 0,
        autoFlattenParallax: 0,
        exaggeration: get(peakFinderExaggeration),
        // no clearance clamp, floor nor fraction: the fraction rule floated the eye 320 m above a 4800 m
        // summit, and the eye height is chosen outright via `setFocusLift`
        cameraClearance: 0,
        cameraClearanceFraction: 0,
        // finer than the live map: the mesh IS the ridge line here
        meshResolution: get(peakFinderMeshResolution),
        // far ranges: tangram's factor rule alone stops the ground a few km out...
        viewDistanceFactor: get(peakFinderViewDistance),
        // ...and shrinks near the ground, hence a floor in metres...
        viewDistance: terrainViewDistance(),
        // ...and the same ceiling, else the factor rule reaches past a shorter setting
        viewDistanceMax: terrainViewDistance(),
        // no drape: this map has no base layers; the surface shader paints the ground
        drapeFillsEnabled: false,
        drapeLinesEnabled: false,
        // half of it is also the visible cut's budget, so this sets the LOD floor too
        meshCacheSize: get(peakFinderMeshCacheSize),
        // no edge stitching: its mask is in the mesh cache key and depends on the visible cut, so turning
        // remints meshes. The surfaces are skirted, so it fixes nothing here.
        tileEdgeStitchingEnabled: false,
        // no shared ground: the only layer is billboards and the surface shader already painted the terrain,
        // so the ground pass drew the mesh twice (10.6 ms of a 22 ms frame on a Crosscall)
        sharedGroundEnabled: false,
        // generous: a summit on or just behind a ridge is exactly what this view is for
        billboardOcclusionEnabled: true,
        billboardOcclusionTolerance: get(peakFinderOcclusion),
        // the live summit tiles' LOD floor only; the terrain mesh has its own budget
        maxTileZoomCoarsening: get(peakFinderTileCoarsening),
        elevationPrefetchEnabled: true,
        // sized for a panorama: the SDK's 192-grid default thrashed, keeping three decode threads per
        // ElevationManager busy (11x the render thread on a Crosscall)
        elevationCacheSize: get(peakFinderElevationCacheSize)
    });
    resetTileCoarsening();
    // After the terrain exists — it is what carries these.
    applyTerrainZoomCap();
    applyGeoThreeTerrain();

    // placed before the first-person touch model, or setTilt/setMapRotation would turn it in place.
    // `moveEyeTo`, not `moveTo`: `moveTo` takes a focus, which at this tilt puts the eye km behind the summit.
    camera().moveEyeTo(toPosition(session.entryPosition), {
        zoom: effectiveZoom(),
        rotation: initialRotation,
        tilt: get(peakFinderTilt)
    });
    setFocusLift(get(peakFinderElevation));
    // first person: a one-finger drag turns the view about the camera; the map's orbit model would send
    // the focus km away at this tilt
    map.set('freeRoamMode', 'FREE_ROAM_MODE_FIRST_PERSON');

    applyLook();
    applyImagery();
    // before the layer: the style bakes the eye altitude into `text-rank`; after the camera: it reads the eye
    session.eyeGroundElevation = await resolveEyeGroundElevation();
    buildPeaksLayer();
    // After the summit layer, which the sun's top layer has to stay over.
    const skyContext: PeakFinderSkyContext = {
        map,
        eye: () => session.viewpoint,
        dark: () => isPeakFinderDark(),
        degreesPerDp: () => currentFieldOfViewY() / Math.max(1, (session.panoramaView?.getMeasuredHeight() ?? 0) / Screen.mainScreen.scale)
    };
    setupSkySelection(skyContext);
    setupPeakFinderSun(skyContext);
    setupPeakFinderMoon(skyContext);
    setupPeakFinderStars(skyContext);
    // not awaited: the layer already draws, and swaps onto the collected set once it lands
    loadStaticPeaks();
    // A tap on empty ground or sky clears the chip, the way tapping the map elsewhere deselects.
    map.onClick(() => {
        peakFinderSelectedPeak.set(null);
        clearSkySelection();
    });
    // the camera is placed by now: the first meaningful eye reading
    updateViewpoint();
    publishHeading();
    // The sun needs the eye, and lights the relief from where it is seen.
    updatePeakFinderSun(true);
    updatePeakFinderMoon();
    updatePeakFinderStars(true);
    applySun();
    // a first-person two-finger drag MOVES the camera, so moves also walk the eye off its summit set
    map.onMove(
        () => {
            updateViewpoint();
            publishHeading();
            applyTileCoarsening();
            checkStaticPeaks();
            updatePeakFinderSun();
            updatePeakFinderMoon();
            updatePeakFinderStars();
        },
        { throttle: 100 }
    );
    // AR survives a rebuild of the view (a rotation, an activity re-create), so the hole has to be
    // re-opened on the new surface.
    if (get(peakFinderArActive)) {
        setMapTranslucent(true);
    }
});

/**
 * `map.destroy()` releases every id the map built; the two sources are the live map's, only borrowed.
 * The view outlives the facade and holds the terrain itself, hence `setTerrainOptions(null)` below.
 */
export function teardownPanorama() {
    // idempotent: one mode can produce two `onDestroy` calls
    if (!session.panorama && !session.panoramaView) {
        return;
    }
    session.panoramaView?.off('layoutChanged', onPanoramaLayout);
    session.panoramaView?.off('mapInteraction', onPanoramaInteraction);
    dropEffect();
    // layers off the map first: `destroy()` leaves them in the native `Layers`, keeping the ElevationManager
    // and its prefetch threads alive (six threads burned 11x the render thread on a Crosscall)
    teardownPeakFinderSun();
    teardownPeakFinderMoon();
    teardownPeakFinderStars();
    teardownSkySelection();
    forgetLook();
    forgetShaderSky(session.panorama);
    panoramaImagery.set(null);
    try {
        session.panorama?.layers().clear();
    } catch (error) {
        DEV_LOG && console.log('peakFinder: could not clear the panorama layers', error);
    }
    forgetPeaks();
    // detach the terrain: the view's Options still holds it, with its ElevationManager, threads and grid
    // cache (a GB leaked per visit). The bridge's options object resolves; the view wrapper's does not.
    session.panorama?.set('terrainOptions', null as never);
    session.panorama?.destroy();
    session.panorama = null;
    session.panoramaView = null;
    // borrowed, not owned: destroying them tore down the live map's own sources
    demSource = null;
    session.peaksSource = null;
}

/** Nothing to put back: the live map was never touched, and the panorama's map goes with its component. */
export const exitPeakFinder = tryCatchFunction(async () => {
    if (!isPeakFinderActive()) {
        return;
    }
    stopOrientationFollowing();
    // Before the store, so the surface stops being a hole while the preview is still behind it.
    setMapTranslucent(false);
    peakFinderArActive.set(false);
    peakFinderSelectedPeak.set(null);
    // The next panorama opens on now.
    skyTime.set(null);
    peakFinderElevation.set(get(peakFinderMinElevation));
    peakFinderActive.set(false);
    session.viewpoint = null;
    session.entryPosition = null;
    session.eyeGroundElevation = 0;
    lockOrientation('auto');
});

/**
 * `flyTo` takes the FOCUS, km ahead of the eye at this tilt, so the target is the summit plus the
 * focus-to-eye vector.
 */
export const flyToSelectedPeak = tryCatchFunction(async () => {
    const peak = get(peakFinderSelectedPeak);
    const from = currentEye() ?? session.viewpoint;
    if (!peak || !session.panorama || !session.panoramaView || !from) {
        return;
    }
    peakFinderSelectedPeak.set(null);
    const mapCamera = camera();
    const summit = toPosition(peak.position);
    const focus = mapCamera.position();
    const eye = mapCamera.eyePosition();
    const target: Position = [summit[0] + (focus[0] - eye[0]), summit[1] + (focus[1] - eye[1])];
    // The eye is about to land ON the summit, which is what `viewpoint` means.
    session.viewpoint = peak.position;
    session.panoramaView.flyTo(
        { longitude: target[0], latitude: target[1] },
        { zoom: effectiveZoom(), tilt: get(peakFinderTilt), climbHeight: Math.min(2000, computeDistanceBetween(from, peak.position) * 0.1) }
    );
});

/** Loaded on demand: it pulls in the sensors plugin, and `Map.svelte` imports this file at startup. */
export const toggleHeadingFollowing = tryCatchFunction(async () => {
    const orientation = await import('~/mapModules/features/peakFinderOrientation');
    // Switched by hand, the sensors are the user's from now on: leaving AR must not stop them, and
    // there is nothing left for it to stop if they are switched off during AR.
    arStartedFollowing = false;
    if (get(peakFinderHeadingFollowing)) {
        await orientation.stopOrientationFollowing();
    } else {
        // The compass is AR without the camera: heading AND pitch.
        await orientation.startOrientationFollowing(true);
    }
});

/**
 * AR: a transparent clear colour and a translucent GL surface over the `<cameraview>`. `setTranslucent` also
 * raises the z-order, which is what matters: a SurfaceView can only reveal another surface under it.
 */
export const toggleArMode = tryCatchFunction(async () => {
    if (get(peakFinderArActive)) {
        peakFinderArActive.set(false);
        setMapTranslucent(false);
        // stop the sensors only if AR started them, or they keep polling after AR is off
        if (arStartedFollowing) {
            arStartedFollowing = false;
            stopOrientationFollowing();
        }
        return;
    }
    const { isPermResultAuthorized, request } = await import('@nativescript-community/perms');
    if (!isPermResultAuthorized(await request('camera'))) {
        // Refused: the panorama itself still works, so this is a snack rather than an error.
        showToast(lc('missing_camera_permission'));
        return;
    }
    // The preview is created by the `{#if}` in Map.svelte reacting to this, so the surface is made
    // translucent after it — otherwise there is nothing behind the hole yet and the map goes black.
    arStartedFollowing = !get(peakFinderHeadingFollowing);
    peakFinderArActive.set(true);
    setMapTranslucent(true);
});

function setMapTranslucent(translucent: boolean) {
    const nativeMapView = session.panoramaView?.mapView;
    // Guarded: `setTranslucent` is on the SDK's own MapView, not on the NativeScript wrapper.
    if (nativeMapView?.setTranslucent) {
        nativeMapView.setTranslucent(translucent);
        if (__ANDROID__) {
            // Always the media-overlay layer, not only in AR: the live map is a surface too, and the
            // one re-created when AR hands it back landed OVER the panorama - see-through after AR.
            nativeMapView.setZOrderMediaOverlay(true);
        }
    }
}

async function startFollowingForAr() {
    if (get(peakFinderHeadingFollowing)) {
        return;
    }
    const orientation = await import('~/mapModules/features/peakFinderOrientation');
    await orientation.startOrientationFollowing(true);
}

/** A finger-turned panorama keeps its own range and returns to its tilt, not wherever the phone pointed. */
function applyTiltRange() {
    const aimed = get(peakFinderArActive) || get(peakFinderHeadingFollowing);
    applyTiltBounds();
    if (!aimed) {
        session.panoramaView?.setTilt(get(peakFinderTilt), 0.3);
    }
}

/** The stars are overhead: with them on, the finger may look straight up too. */
function applyTiltBounds() {
    const aimed = get(peakFinderArActive) || get(peakFinderHeadingFollowing);
    session.panorama.set('tiltRange', aimed || get(peakFinderStars) ? [-90, 90] : PANORAMA_RANGE);
}

export function stopOrientationFollowing() {
    if (!get(peakFinderHeadingFollowing)) {
        return;
    }
    import('~/mapModules/features/peakFinderOrientation')
        .then((orientation) => orientation.stopOrientationFollowing())
        .catch((error) => DEV_LOG && console.log('peakFinder: stopping the orientation sensors', error));
}

/** The panorama's view, for the orientation sensors: they turn the VIEW, not the camera. */
export function panoramaMapView(): MassifMapView {
    return session.panoramaView;
}

/** When the user last touched the panorama, ms: the sensors yield to the finger. */
let lastInteraction = 0;
function onPanoramaInteraction() {
    lastInteraction = Date.now();
}
export function panoramaInteractionTime() {
    return lastInteraction;
}

/** Where the panorama stands, `[lon, lat, alt]` — what the magnetic declination is worked out from. */
export function panoramaPosition(): Position {
    return camera()?.position() ?? null;
}

/** Opens the settings sheet, on `tab` (the sky button opens the sky). No dim: the panorama stays visible, and live, under it. */
export const showPeakFinderSettings = tryCatchFunction(async (tab?: PeakFinderTabId) => {
    const component = (await import('~/components/peaks/PeakFinderSettings.svelte')).default;
    await showSettingsSheet({ view: component, props: { tab }, disableDimBackground: true, trackingScrollView: 'collectionView' });
});

/** The look changes that are live property writes. The label ones rebuild the decoder instead. */
function applyLive(store: { subscribe: (run: (value) => void) => unknown }, apply: () => void) {
    store.subscribe(() => {
        if (!session.panorama) {
            return;
        }
        try {
            apply();
        } catch (error) {
            showError(error);
        }
    });
}

// Each mode's own switch, so entering AR (which re-applies the palette itself) does not do it twice.
applyLive(peakFinderDark, () => !get(peakFinderArActive) && applyPalette());
applyLive(peakFinderArDark, () => get(peakFinderArActive) && applyPalette());
applyLive(peakFinderSelectedPeak, () => applySelectedPeak());
applyLive(peakFinderLook, changeLook);
applyLive(peakFinderSource, applyImagery);
applyLive(peakFinderSky, applyAtmosphere);
applyLive(peakFinderFog, applyAtmosphere);
applyLive(peakFinderFogDistance, applyAtmosphere);
// its star layer replaces the sky shader's stars
applyLive(peakFinderStars, applyAtmosphere);
applyLive(peakFinderShadows, applySun);
applyLive(peakFinderShadowStrength, applySun);
applyLive(peakFinderOutlineWidth, applyReliefOutline);
applyLive(peakFinderHorizonBoost, applyReliefOutline);
applyLive(peakFinderExaggeration, () => terrain().set('exaggeration', get(peakFinderExaggeration)));
applyLive(peakFinderArOutlineWidth, applyReliefOutline);
applyLive(peakFinderArHorizonBoost, applyReliefOutline);
applyLive(peakFinderHillshade, applyReliefSurface);
applyLive(terrainSunAzimuth, applySun);
applyLive(terrainSunAltitude, applySun);
applyLive(peakFinderSun, applySun);
applyLive(skyTime, applySun);
applyLive(peakFinderOcclusion, () => terrain().set('billboardOcclusionTolerance', get(peakFinderOcclusion)));
applyLive(peakFinderViewDistance, () => terrain().set('viewDistanceFactor', get(peakFinderViewDistance)));
applyLive(peakFinderViewDistanceMetres, () => !isRealistic() && applyViewDistance());
applyLive(peakFinderRealisticViewDistance, () => isRealistic() && applyViewDistance());
applyLive(peakFinderDrapeCacheSize, () => isRealistic() && terrain().set('drapeCacheSize', get(peakFinderDrapeCacheSize)));
applyLive(peakFinderTileLodFactor, () => isRealistic() && session.panorama.set('tileLODFactor', get(peakFinderTileLodFactor)));
// The other three knobs that decide WHAT was collected rather than how it is drawn.
applyLive(peakFinderPeakZoom, () => {
    // Shared with the engine-side source, where it is the zoom the tiles are READ at - and part of
    // the disk cache's name, so the chain is rebuilt.
    if (hasDetailPeaksSource()) {
        resetDetailPeaksSource();
        rebuildPeaksLayer();
    }
    refreshStaticPeaks();
});
applyLive(peakFinderPeakCount, refreshStaticPeaks);
applyLive(peakFinderPeakMinElevation, refreshStaticPeaks);
applyLive(peakFinderDetailLevels, rebuildDetailPeaks);
applyLive(peakFinderDetailFeatures, rebuildDetailPeaks);
// Switching it OFF wants the layer pointed back at whatever is behind it, and ON wants the source
// built - both of which `createPeaks` decides, so both are a rebuild.
applyLive(peakFinderDetailSource, rebuildPeaksLayer);
applyLive(peakFinderMeshResolution, () => terrain().set('meshResolution', get(peakFinderMeshResolution)));
applyLive(peakFinderTerrainMaxZoom, applyTerrainZoomCap);
// A re-cull, not a re-decode: `TileLayer` watches this one and drops its cull state when it moves.
applyLive(peakFinderTileCoarsening, applyTileCoarsening);
applyLive(peakFinderTilt, () => session.panoramaView?.setTilt(get(peakFinderTilt), 0));
applyLive(peakFinderMaxFieldOfView, applyFieldOfView);
applyLive(peakFinderLensCorrection, applyFieldOfView);
applyLive(peakFinderLabelLayout, rebuildPeaksLayer);
applyLive(peakFinderStarsLabelsOnSummits, rebuildPeaksLayer);
applyLive(peakFinderLabelRowHeight, rebuildPeaksLayer);
applyLive(peakFinderLabelAngle, rebuildPeaksLayer);
applyLive(peakFinderLabelRows, rebuildPeaksLayer);
applyLive(peakFinderLabelMinDistance, rebuildPeaksLayer);
applyLive(peakFinderLabelPersist, rebuildPeaksLayer);
applyLive(peakFinderLabelTextSize, rebuildPeaksLayer);
applyLive(peakFinderLabelWrap, rebuildPeaksLayer);
// An OPTION, not style text — so it is written, not re-decoded.
applyLive(peakFinderLabelPadding, applyLabelPadding);
applyLive(peakFinderLabelMaxDistance, rebuildPeaksLayer);
// on again is free: the collected source is kept, owned and released by the panorama's map
applyLive(peakFinderStaticPeaks, () => {
    if (get(peakFinderStaticPeaks) && !hasStaticPeaksSource()) {
        loadStaticPeaks();
    } else {
        rebuildPeaksLayer();
    }
});
// Changed from the settings sheet while the panorama is up: turn now rather than on the next entry.
applyLive(peakFinderScreenOrientation, () => lockOrientation(screenOrientation()));
// AR turns the clear colour into a hole for the camera preview to show through, and takes over the
// tilt as well as the rotation — a panorama held up at the sky has to be able to look up.
applyLive(peakFinderArActive, () => {
    // the whole look, not the atmosphere alone: surface shader, effect alpha, and label colours (style text)
    applyPalette();
    // in AR the field of view is a measurement of the camera, not a preference
    applyFieldOfView();
    applyTiltRange();
    if (get(peakFinderArActive)) {
        startFollowingForAr().catch((error) => showError(error));
    }
});
applyLive(peakFinderHeadingFollowing, applyTiltRange);
applyLive(peakFinderStars, () => {
    applyTiltBounds();
    if (get(peakFinderStarsLabelsOnSummits) && get(peakFinderLabelLayout) !== 'skyline') {
        rebuildPeaksLayer();
    }
});

/** The live map going away takes the panorama with it — the app is shutting down or re-creating. */
function onMapDestroyed() {
    stopOrientationFollowing();
    teardownPanorama();
    session.viewpoint = null;
    session.entryPosition = null;
    session.eyeGroundElevation = 0;
    peakFinderActive.set(false);
    peakFinderArActive.set(false);
}

registerMapModule('peakFinder', { onMapDestroyed });

declare module '~/mapModules/registry' {
    interface MapModules {
        peakFinder: { onMapDestroyed: () => void };
    }
}

registerMapFeature({
    id: 'peakFinder',
    itemActions: (item) => {
        // A route has no single viewpoint to stand at, and without a DEM there is no terrain to look at.
        if (!item || !!item.route || !get(peakFinderEnabled) || !packageService.hasElevation()) {
            return [];
        }
        return [
            {
                id: 'peaks',
                // just after `astronomy`
                order: 115,
                text: 'mdi-summit',
                tooltip: lc('peaks'),
                onTap: () => enterPeakFinder(item)
            }
        ];
    }
});
