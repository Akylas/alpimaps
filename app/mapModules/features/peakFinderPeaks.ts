import type * as api from '@nativescript-community/ui-massifmaps/api';
import type { MassifLayer, MassifSource } from '@nativescript-community/ui-massifmaps/api';
import { File, Folder, Screen, knownFolders, path } from '@nativescript/core';
import { get } from 'svelte/store';
import { MAP_GAP, MAP_TOP_ROW } from '~/components/ui/metrics';
import { clearSkySelection, raiseSkySelection } from '~/mapModules/features/peakFinderCelestial';
import { raisePeakFinderSun } from '~/mapModules/features/peakFinderSun';
import { TO_RADIANS } from '~/mapModules/features/peakFinderGeometry';
import { currentEye, session, viewDistanceMetres } from '~/mapModules/features/peakFinderSession';
import { archiveSpec } from '~/mapModules/localData/archives';
import { type FeatureClickData, featureClickData } from '~/mapModules/MapModule';
import { PANORAMA_PEAKS_LAYER, collectPanoramaPeaks, peaksToGeoJSON } from '~/mapModules/terrain/panoramaPeaks';
import { peaksStyle, summitRowHeight } from '~/mapModules/terrain/peaksStyle';
import { packageService } from '~/services/PackageService';
import { nutiProps } from '~/stores/mapStore';
import {
    isPeakFinderDark,
    peakFinderDetailFeatures,
    peakFinderDetailLevels,
    peakFinderDetailSource,
    peakFinderElevation,
    peakFinderLabelAngle,
    peakFinderLabelLayout,
    peakFinderLabelMaxDistance,
    peakFinderLabelMinDistance,
    peakFinderLabelPersist,
    peakFinderLabelRowHeight,
    peakFinderLabelRows,
    peakFinderLabelTextSize,
    peakFinderLabelWrap,
    peakFinderPeakCount,
    peakFinderPeakMinElevation,
    peakFinderPeakZoom,
    peakFinderSelectedPeak,
    peakFinderStaticPeaks,
    peakFinderStars,
    peakFinderStarsLabelsOnSummits
} from '~/stores/terrainStore';
import { type MapPos, computeDistanceBetween } from '~/utils/geo';
import { windowInset } from '~/variables';

const PEAKS_LAYER_ID = 'layer.peaks';
const PEAKS_DECODER_ID = 'decoder.peaks';
/** Fixed, not generation-stamped: one summit set per panorama. */
const STATIC_PEAKS_SOURCE_ID = 'source.peaks.static';
const DETAIL_PEAKS_SOURCE_ID = 'source.peaks.detail';
const DETAIL_PEAKS_CACHE_ID = 'source.peaks.detail.cache';
const DETAIL_PEAKS_BASE_ID = 'source.peaks.detail.base';
const DETAIL_PEAKS_STORE_ID = 'source.peaks.detail.store';
/** A rebuild reads 64 detail tiles, 1-2 s per coarse tile on a Crosscall. */
const DETAIL_PEAKS_STORE_BYTES = 64 * 1024 * 1024;
const DETAIL_PEAKS_STORE_FOLDER = 'peakfinder_cache';
/**
 * Rebuilding one coarse tile reads 4^levels finer ones (64 by default), so a miss costs 64 reads and a
 * rebuild. The SDK default (6 MB) is sized for raster tiles.
 */
const DETAIL_PEAKS_CACHE_BYTES = 32 * 1024 * 1024;

let staticPeaksSource: MassifSource = null;
let detailPeaksSource: MassifSource = null;
/** Wraps the detail source; what the layer actually reads. */
let detailPeaksCache: MassifSource = null;
/** Disk cache between the detail source and the memory cache. */
let detailPeaksStore: MassifSource = null;
/** The base map files the detail source reads, without the contours and routes merged into the map's. */
let detailPeaksBase: MassifSource = null;
let detailSourceAvailable: boolean | undefined;
let peaksLayer: MassifLayer = null;
let peaksDecoder: api.MassifObject<'massif::MBVectorTileDecoder'> = null;
/** Bumped per rebuild, so a new layer/decoder pair never collides with the one still on the map. */
let peaksGeneration = 0;

/** The map's label size preference, so summit names match its labels. */
function mapFontScale(): number {
    const store = nutiProps.getSettingsOptions('_fontscale')?.store;
    return store ? get(store) || 1 : 1;
}

/** Air between the top controls and the highest names: a name wrapped on two lines rises past the height estimated for it. */
const LABEL_TOP_AIR = 5 * MAP_GAP;

/** Auto: the height of a name wrapped at `peakFinderLabelWrap` at the label angle, plate included, under the top controls. */
let builtRowFraction = 0;
function labelRowFraction() {
    const height = (session.panoramaView?.getMeasuredHeight() ?? 0) / Screen.mainScreen.scale;
    const size = get(peakFinderLabelTextSize) * mapFontScale();
    const width = (get(peakFinderLabelWrap) || 160) + size * 2.5 + 10;
    const angle = get(peakFinderLabelAngle) * TO_RADIANS;
    const row = summitRowHeight({
        manual: get(peakFinderLabelRowHeight),
        nameHeight: width * Math.sin(angle) + (size * 2.6 + 4) * Math.cos(angle) + 10,
        // the names rise above the row: keep them under the status bar and the close, heading and settings controls
        topClearance: get(windowInset).top + MAP_TOP_ROW + LABEL_TOP_AIR
    });
    builtRowFraction = height > 0 ? Math.min(0.9, row / height) : 0.2;
    return builtRowFraction;
}

/** With stars and labels-on-summits on, follow the skyline to keep the sky clear. */
function labelLayout() {
    return get(peakFinderStars) && get(peakFinderStarsLabelsOnSummits) ? 'skyline' : get(peakFinderLabelLayout);
}

function currentPeaksStyle() {
    return peaksStyle({
        dark: isPeakFinderDark(),
        // baked in: CartoCSS has no camera height, and the style is rebuilt when the viewpoint changes
        eyeElevation: session.eyeGroundElevation + get(peakFinderElevation),
        fontScale: mapFontScale(),
        pinTop: labelLayout() === 'top',
        followSkyline: labelLayout() === 'skyline',
        band: labelRowFraction(),
        // A row held at a fixed height is held at the band's.
        topOffset: labelRowFraction(),
        textSize: get(peakFinderLabelTextSize),
        wrapWidth: get(peakFinderLabelWrap),
        selectedFill: isPeakFinderDark() ? '#a8c0ff' : '#2f4f9e',
        textAngle: get(peakFinderLabelAngle),
        maxRows: get(peakFinderLabelRows),
        minDistance: get(peakFinderLabelMinDistance),
        persistPasses: get(peakFinderLabelPersist),
        maxDistance: get(peakFinderLabelMaxDistance)
    });
}

/** Ids carry a generation: a rebuild stands its new layer up while the old one is still on the map. */
function createPeaks(): { layer: MassifLayer; decoder: api.MassifObject<'massif::MBVectorTileDecoder'> } {
    // engine-side source first (no viewpoint needed), then the collected snapshot, then the raw tiles.
    // The store is read here so switching the snapshot off falls back to the live tiles.
    const source = ensureDetailPeaksSource() ?? (get(peakFinderStaticPeaks) ? staticPeaksSource : null) ?? session.peaksSource;
    if (!session.panorama || !source) {
        return null;
    }
    peaksGeneration += 1;
    const css = currentPeaksStyle();
    DEV_LOG &&
        console.log(
            'peakFinder: label style',
            JSON.stringify(css.split('\n').filter((line) => /callout-screen-anchor|callout-max-rows|callout-align|text-orientation|text-min-distance|callout-step|text-size|text-rank/.test(line)))
        );
    const decoder = session.panorama.style(`${PEAKS_DECODER_ID}.${peaksGeneration}`, {
        type: 'mbvt',
        cartocss: { type: 'cartocss', css }
    });
    applySelectedPeak(decoder);
    const layer = session.panorama.buildLayer(`${PEAKS_LAYER_ID}.${peaksGeneration}`, {
        type: 'vector',
        source: source.handle,
        style: decoder.id,
        preloading: true,
        // The labels are the only thing drawn over the relief, so they go last.
        labelRenderOrder: 'VECTOR_TILE_RENDER_ORDER_LAST',
        tileSubstitutionPolicy: 'TILE_SUBSTITUTION_POLICY_VISIBLE'
        // no `postProcessed: false`: first post-process opt-out switches to the blend-blit path
        // and the panorama renders visibly darker
    });
    layer.onFeatureClick((e) => {
        e.consumed = onPeakClicked(featureClickData(e));
    });
    return { layer, decoder };
}

export function buildPeaksLayer() {
    const built = createPeaks();
    if (!built) {
        DEV_LOG && console.log('peakFinder: no vector source, so no summit labels');
        return;
    }
    peaksLayer = built.layer;
    peaksDecoder = built.decoder;
    session.panorama.add(peaksLayer);
}

function applyDetailPeaksOptions() {
    detailPeaksSource?.apply({
        maxDetailLevels: get(peakFinderDetailLevels),
        maxFeatures: get(peakFinderDetailFeatures),
        // What the cap ranks by, and the order a panorama is read in.
        rankProperty: 'ele'
    } as never);
}

/**
 * The base map alone: the map's source merges contours and routes behind one lock, and summits are only
 * in the base file. Half the time.
 */
function detailPeaksBaseSource(): MassifSource {
    const archives = packageService.localBaseArchives;
    if (!archives?.length) {
        return session.peaksSource;
    }
    const specs = archives.map(archiveSpec);
    const spec = specs.reduce((first, second) => ({ type: 'ordered' as const, source: first, source2: second }) as unknown as (typeof specs)[0]);
    detailPeaksBase = session.panorama.source(DETAIL_PEAKS_BASE_ID, spec);
    return detailPeaksBase;
}

/**
 * The disk cache's file, named for everything that decides what a rebuilt tile holds - so a change
 * opens another file rather than serving stale tiles. Older files are removed.
 */
function detailPeaksStorePath() {
    const folder = Folder.fromPath(path.join(knownFolders.temp().path, DETAIL_PEAKS_STORE_FOLDER));
    const archives = packageService.localBaseArchives ?? [];
    const signature = archives.map((archive) => `${archive.path}:${archive.size}`).join('|');
    let hash = 0;
    for (let index = 0; index < signature.length; index++) {
        hash = (hash * 31 + signature.charCodeAt(index)) | 0;
    }
    const name = `peaks.${get(peakFinderPeakZoom)}.${get(peakFinderDetailLevels)}.${get(peakFinderDetailFeatures)}.${(hash >>> 0).toString(16)}.db`;
    folder
        .getEntitiesSync()
        .filter((entity) => entity.name !== name && entity.name.startsWith('peaks.'))
        .forEach((entity) => File.fromPath(entity.path).removeSync());
    return path.join(folder.path, name);
}

export function resetDetailPeaksSource() {
    for (const source of [detailPeaksCache, detailPeaksStore, detailPeaksSource, detailPeaksBase]) {
        source?.destroy();
    }
    detailPeaksCache = detailPeaksStore = detailPeaksSource = detailPeaksBase = null;
}

function ensureDetailPeaksSource(): MassifSource {
    if (!get(peakFinderDetailSource) || !session.panorama || !session.peaksSource || detailSourceAvailable === false) {
        return null;
    }
    if (detailPeaksCache) {
        return detailPeaksCache;
    }
    try {
        // cast: the generated spec union predates this source (hence the try/catch too)
        const spec = { type: 'point-detail', source: detailPeaksBaseSource().handle, layer: PANORAMA_PEAKS_LAYER, detailZoom: get(peakFinderPeakZoom) } as unknown as Parameters<
            typeof session.panorama.source
        >[1];
        detailPeaksSource = session.panorama.source(DETAIL_PEAKS_SOURCE_ID, spec);
        applyDetailPeaksOptions();
        detailPeaksStore = session.panorama.source(DETAIL_PEAKS_STORE_ID, {
            type: 'persistent-cache',
            source: detailPeaksSource.handle,
            capacity: DETAIL_PEAKS_STORE_BYTES,
            databasePath: detailPeaksStorePath()
        });
        // the layer reads the memory cache, so a dropped tile is not 64 reads and a rebuild
        detailPeaksCache = session.panorama.source(DETAIL_PEAKS_CACHE_ID, {
            type: 'memory-cache',
            source: detailPeaksStore.handle,
            capacity: DETAIL_PEAKS_CACHE_BYTES
        });
        detailSourceAvailable = true;
        DEV_LOG && console.log('peakFinder: summit detail source built, detail zoom', get(peakFinderPeakZoom));
    } catch (error) {
        detailSourceAvailable = false;
        resetDetailPeaksSource();
        DEV_LOG && console.log('peakFinder: no PointDetailTileDataSource in this SDK build', error);
    }
    return detailPeaksCache;
}

/** The margin is the hysteresis: no recollection until the eye has moved viewDistance x (MARGIN - 1). */
const PEAKS_COLLECT_MARGIN = 1.25;

let staticPeaksCentre: MapPos = null;
let staticPeaksRadius = 0;
/** The declared layer inside `staticPeaksSource`; a refresh replaces its document rather than it. */
let staticPeaksLayerIndex = 0;
/** One sweep at a time. Two would read the same tiles twice and race on the document. */
let staticPeaksLoading = false;
/**
 * A failed sweep is not retried: no collected centre is the retry condition, and a sweep reads thousands
 * of tiles on every move event.
 */
let staticPeaksFailed = false;

/** The snapshot is only the fallback for a build without `PointDetailTileDataSource`. */
function staticPeaksNeeded(): boolean {
    return get(peakFinderStaticPeaks) && !ensureDetailPeaksSource();
}

/**
 * Fire and forget: the live layer draws until the sweep lands. A refresh is `setGeoJSON` in place so the
 * layer never moves; only the first collection swaps the layer's source.
 */
export async function loadStaticPeaks() {
    if (!session.panorama || staticPeaksLoading || staticPeaksFailed || !staticPeaksNeeded()) {
        return;
    }
    const centre = currentEye();
    if (!centre) {
        return;
    }
    const radius = viewDistanceMetres() * PEAKS_COLLECT_MARGIN;
    staticPeaksLoading = true;
    try {
        const peaks = await collectPanoramaPeaks(centre, {
            radius,
            zoom: get(peakFinderPeakZoom),
            maxCount: get(peakFinderPeakCount),
            minElevation: get(peakFinderPeakMinElevation)
        });
        // only the map going away matters: an outdated set is still better than none
        if (!peaks.length || !session.panorama) {
            DEV_LOG && console.log('peakFinder: no static summit set', peaks.length);
            return;
        }
        const first = !staticPeaksSource;
        if (first) {
            // minZoom 0 / maxZoom 24: the set is in memory, so every zoom serves all of it
            staticPeaksSource = session.panorama.source(STATIC_PEAKS_SOURCE_ID, { type: 'geojson', defaultLayerBuffer: 0, simplifyTolerance: 0, minZoom: 0, maxZoom: 24 });
            staticPeaksLayerIndex = staticPeaksSource.createLayer(PANORAMA_PEAKS_LAYER);
        }
        staticPeaksSource.setGeoJSON(staticPeaksLayerIndex, peaksToGeoJSON(peaks));
        staticPeaksCentre = centre;
        staticPeaksRadius = radius;
        DEV_LOG && console.log('peakFinder: static summit set', peaks.length, 'peaks', first ? '(first)' : '(refresh)');
        if (first) {
            rebuildPeaksLayer();
        }
    } catch (error) {
        // not worth a dialog (the live layer still works), nor a retry: see `staticPeaksFailed`
        staticPeaksFailed = true;
        DEV_LOG && console.log('peakFinder: collecting the summit set failed, not retrying', error);
    } finally {
        staticPeaksLoading = false;
    }
}

/** Recollects once the collected disc no longer reaches the full view distance from the eye. */
export function checkStaticPeaks() {
    if (staticPeaksLoading || staticPeaksFailed || !staticPeaksNeeded()) {
        return;
    }
    if (!staticPeaksCentre) {
        loadStaticPeaks();
        return;
    }
    const centre = currentEye();
    if (centre && computeDistanceBetween(staticPeaksCentre, centre) > staticPeaksRadius - viewDistanceMetres()) {
        loadStaticPeaks();
    }
}

export function refreshStaticPeaks() {
    staticPeaksCentre = null;
    staticPeaksRadius = 0;
    // The knobs that size the sweep are also the ones that can make a failing one succeed, so
    // changing any of them is what clears the refusal.
    staticPeaksFailed = false;
    loadStaticPeaks();
}

/** Label knobs are style TEXT, hence a new decoder; swapped in place to keep its stack position. */
export function rebuildPeaksLayer() {
    if (!session.panorama || !peaksLayer) {
        return;
    }
    const previousLayer = peaksLayer;
    const previousDecoder = peaksDecoder;
    const built = createPeaks();
    if (!built) {
        return;
    }
    peaksLayer = built.layer;
    peaksDecoder = built.decoder;
    session.panorama.removeLayer(previousLayer);
    session.panorama.add(peaksLayer);
    raisePeakFinderSun();
    raiseSkySelection();
    previousLayer.destroy();
    previousDecoder?.destroy();
}

/** A style parameter, so a write on the live decoder rather than a rebuild. */
export function applySelectedPeak(decoder = peaksDecoder) {
    decoder?.set('params.selected_peak', get(peakFinderSelectedPeak)?.key ?? '');
}

/** A tap on a summit label fills the overlay's chip instead of opening the item sheet. */
function onPeakClicked({ featureData, featurePosition }: FeatureClickData): boolean {
    if (!featurePosition) {
        return false;
    }
    const name = featureData?.name;
    if (!name) {
        return false;
    }
    const elevation = featureData.ele !== undefined ? Math.round(Number(featureData.ele)) : undefined;
    clearSkySelection();
    peakFinderSelectedPeak.set({
        // What the style compares with, `[name] + '|' + [ele]` - the raw values, as the tile has them.
        key: `${name}|${featureData.ele ?? ''}`,
        name,
        elevation,
        position: featurePosition,
        distance: session.viewpoint ? computeDistanceBetween(session.viewpoint, featurePosition) : 0
    });
    return true;
}

/** A rotation changes the height, so the fraction: rebuilt when it moved. */
export function rebuildPeaksLayerIfRowMoved() {
    const previous = builtRowFraction;
    if (Math.abs(labelRowFraction() - previous) > 0.005) {
        rebuildPeaksLayer();
    }
}

// What a rebuilt tile holds, so a new disk cache: see `detailPeaksStorePath`.
export function rebuildDetailPeaks() {
    resetDetailPeaksSource();
    rebuildPeaksLayer();
}

export function hasDetailPeaksSource() {
    return !!detailPeaksSource;
}

export function hasStaticPeaksSource() {
    return !!staticPeaksSource;
}

export function forgetPeaks() {
    peaksLayer = null;
    peaksDecoder = null;
    // Both are built ON the panorama's map, so `destroy()` below releases them - only the
    // references go here. `detailSourceAvailable` is a fact about the BUILD, so it survives.
    staticPeaksSource = null;
    staticPeaksFailed = false;
    detailPeaksCache = detailPeaksStore = detailPeaksSource = detailPeaksBase = null;
}
