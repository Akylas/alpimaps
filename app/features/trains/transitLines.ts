import type { MassifLayer, MassifSource } from '@nativescript-community/ui-massifmaps/api';
import { NoNetworkError } from '@akylas/nativescript-app-utils/error';
import { createOneTimeWorkerHandler } from '@akylas/nativescript-app-utils/worker/BaseWorkerHandler';
import { showError } from '@shared/utils/showError';
import { navigate } from '@shared/utils/svelte/ui';
import type { Feature, LineString } from 'geojson';
import { derived, get, writable } from 'svelte/store';
import type { StopLine } from '~/features/trains/lines';
import { transitousService } from '~/features/trains/TransitousService';
import { DEFAULT_COLOR, type LineArea, ROUTE_TYPES, TRANSIT_MODES, type TransitMode, featuresOfModes } from '~/features/trains/transitLinesData';
import { lc } from '~/helpers/locale';
import { FeaturePicker, isPickerPending } from '~/mapModules/featurePicker';
import { type FeatureClickData, getMapContext } from '~/mapModules/MapModule';
import { registerMapFeature } from '~/mapModules/mapFeatures';
import { registerMapModule } from '~/mapModules/registry';
import type { IItem } from '~/models/Item';
import { mapActivity, preloading } from '~/stores/mapStore';
import { settingsStore } from '~/stores/settingsStore';
import { type MapBounds, type MapPos, fromBounds } from '~/utils/geo';
import { showSnack } from '~/utils/ui/index.common';

// What is asked from Transitous at once: the view and half of it around, on a grid so that the same place asks the
// same box, the one already cached
const GRID_LON = 0.02;
const GRID_LAT = 0.015;
const VIEW_MARGIN = 0.5;
const MIN_ZOOM = 12;
// below this zoom the view is wide: less around it, the answer grows with the box
const WIDE_VIEW_ZOOM = 13;
const WIDE_VIEW_MARGIN = 0.15;
const MAX_KEPT_BOXES = 4;
// a tap on a line is not on one of its stops
const TAPPED_LINE_RADIUS = 300;
const DEGREE_ROUNDING = 1e4;

export interface LineBox extends LineArea {
    key: string;
}

const roundDegrees = (degrees: number) => Math.round(degrees * DEGREE_ROUNDING) / DEGREE_ROUNDING;

/** The box to ask for around `bounds`: `margin` of its size more on each side, out to the grid. */
export function boxAround(bounds: MapBounds, margin = VIEW_MARGIN): LineBox {
    const { northeast, southwest } = bounds;
    const lonMargin = (northeast.lon - southwest.lon) * margin;
    const latMargin = (northeast.lat - southwest.lat) * margin;
    const min = { lat: roundDegrees(Math.floor((southwest.lat - latMargin) / GRID_LAT) * GRID_LAT), lon: roundDegrees(Math.floor((southwest.lon - lonMargin) / GRID_LON) * GRID_LON) };
    const max = { lat: roundDegrees(Math.ceil((northeast.lat + latMargin) / GRID_LAT) * GRID_LAT), lon: roundDegrees(Math.ceil((northeast.lon + lonMargin) / GRID_LON) * GRID_LON) };
    return { key: `${min.lat}:${min.lon}:${max.lat}:${max.lon}`, min, max };
}

function boxContains(box: LineBox, bounds: MapBounds) {
    return box.min.lat <= bounds.southwest.lat && box.min.lon <= bounds.southwest.lon && box.max.lat >= bounds.northeast.lat && box.max.lon >= bounds.northeast.lon;
}

// The answer is megabytes of JSON: it is read, cut down and joined in a worker, which answers the few lines that are left
const workerHandler = createOneTimeWorkerHandler({ onCreate: () => new Worker('~/features/trains/transitLinesWorker') });
let workerRequests = 0;

/** The lines running in a box, whatever the time. */
export async function getBoxFeatures(box: LineBox) {
    const path = await transitousService.getRouteShapes({ min: box.min, max: box.max });
    const result = await workerHandler.sendMessageToWorker('getTransitLines', { path, areaKey: box.key, area: { min: box.min, max: box.max } }, ++workerRequests);
    return (typeof result === 'string' ? JSON.parse(result) : result) as Feature<LineString>[];
}

/** What the line page needs of a line the map showed: its id, and no trip yet, the page finds one. */
export function lineFromFeature(properties: Record<string, any>, position: MapPos): StopLine {
    const mode = Object.keys(ROUTE_TYPES).find((candidate) => ROUTE_TYPES[candidate] === properties.route_type);
    return {
        id: properties.line_id,
        shortName: properties.route_short_name,
        mode,
        color: properties.route_color ?? null,
        textColor: properties.route_text_color ?? null,
        stopIds: [],
        position,
        directions: []
    };
}

export const showingTransitLines = writable(false);
/** The modes not drawn, of the lines loaded, as a comma list: all are by default. */
export const hiddenTransitModes = settingsStore<string>('transitLinesHidden', '');

export const shownTransitModes = derived(hiddenTransitModes, ($hidden) => TRANSIT_MODES.filter((mode) => !$hidden.split(',').includes(mode)));

export function setTransitModeShown(mode: TransitMode, shown: boolean) {
    const others = get(shownTransitModes).filter((candidate) => candidate !== mode);
    const nowShown = shown ? [...others, mode] : others;
    hiddenTransitModes.set(TRANSIT_MODES.filter((candidate) => !nowShown.includes(candidate)).join(','));
}

let dataSource: MassifSource<'massif::GeoJSONVectorTileDataSource'>;
let transitLayer: MassifLayer<'massif::VectorTileLayer'>;
let routesLayerIndex: number;
// The lines of the last boxes asked for stay in the source: a pan back finds them. The one being loaded is `loadingBox`.
const loadedBoxes = new Map<string, { box: LineBox; features: Feature<LineString>[] }>();
let loadingBox: LineBox;

const transitPicker = new FeaturePicker({
    id: 'transit',
    key: (item) => item.properties.id,
    label: (item) => item.properties.name,
    select: (item) => getMapContext().selectItem({ item, isFeatureInteresting: true, showButtons: true }),
    // shortest code first, then alphabetically: line numbers read as a list that way
    sort: (first, second) => first.properties.ref.length - second.properties.ref.length || first.properties.ref.localeCompare(second.properties.ref),
    closeOpenSheet: true
});

async function showLine(item: IItem, view: 'LineDetails' | 'LineTimesheet') {
    try {
        const { resolveLine } = await import('~/features/trains/lines');
        // the map knows the line, not a trip of it: the page needs one
        const line = await resolveLine(lineFromFeature(item.properties, item.properties.clickPosition), item.properties.clickPosition, TAPPED_LINE_RADIUS);
        if (!line) {
            showSnack({ message: lc('no_departures_found') });
            return;
        }
        const component = (view === 'LineDetails' ? await import('~/features/trains/LineDetails.svelte') : await import('~/features/trains/LineTimesheet.svelte')).default;
        navigate({ page: component, props: { line, directionIndex: 0 } });
    } catch (error) {
        showError(error);
    }
}

const isTransitLine = (item: IItem) => item.properties?.line_id !== undefined && item.properties?.layer === 'routes';

function onTransitTileClicked({ featureData, featureGeometry, featureLayerName, position }: FeatureClickData) {
    // a tap on a road that also carries transit belongs to the road
    if (isPickerPending('routes') || featureLayerName !== 'routes') {
        return;
    }
    const color = featureData.route_color || DEFAULT_COLOR;
    transitPicker.add({
        properties: {
            ...featureData,
            id: featureData.route_id,
            ref: featureData.route_short_name,
            name: featureData.route_short_name,
            class: 'bus',
            symbol: `${color}:${color}:${featureData.route_short_name}:${featureData.route_text_color ?? '#ffffff'}`,
            layer: featureLayerName,
            clickPosition: position
        },
        // what the style highlights: the route_id of the lines drawn
        route: { osmid: featureData.route_id },
        geometry: featureGeometry,
        layer: transitLayer
    } as unknown as IItem);
}

function applyFeatures() {
    const features = featuresOfModes(
        [...loadedBoxes.values()].flatMap((loaded) => loaded.features),
        get(shownTransitModes)
    );
    dataSource.setGeoJSON(routesLayerIndex, { type: 'FeatureCollection', features });
}

shownTransitModes.subscribe(() => {
    if (dataSource && loadedBoxes.size) {
        applyFeatures();
    }
});

async function loadBox(box: LineBox) {
    loadingBox = box;
    mapActivity.set({ text: lc('loading_transit_lines'), progress: 0 });
    const start = Date.now();
    try {
        const features = await getBoxFeatures(box);
        // the map may be gone, or another box asked for, while the lines came
        if (dataSource && loadingBox === box) {
            // one layer: the SDK draws only the first of the layers of a name in a tile, and the style reads `routes`
            loadedBoxes.set(box.key, { box, features });
            for (const oldKey of [...loadedBoxes.keys()].slice(0, Math.max(0, loadedBoxes.size - MAX_KEPT_BOXES))) {
                loadedBoxes.delete(oldKey);
            }
            applyFeatures();
        }
        DEV_LOG && console.log('loadBox', box.key, features.length, 'lines', Date.now() - start, 'ms');
    } catch (error) {
        DEV_LOG && console.error('loadBox', box.key, error);
        if (!(error instanceof NoNetworkError)) {
            showError(error);
        }
    } finally {
        if (loadingBox === box) {
            loadingBox = null;
            mapActivity.set(null);
        }
    }
}

function createTransitLayer(add = true) {
    const mapContext = getMapContext();
    if (!dataSource) {
        // the SDK thins the paths itself, in tile pixels
        dataSource = mapContext.getMap().source('source.transit', { type: 'geojson', minZoom: 0, maxZoom: 24, simplifyTolerance: 2 });
        routesLayerIndex = dataSource.createLayer('routes');
    }
    transitLayer = mapContext.getMap().buildLayer('layer.transit', {
        type: 'vector',
        source: dataSource.id,
        style: mapContext.innerDecoder.id,
        // every zoom: a layer out of its range is not redrawn, a line selected or unselected there would keep its old look
        visibleZoomRange: [0, 24],
        layerBlendingSpeed: 3,
        labelBlendingSpeed: 3,
        preloading: get(preloading),
        tileSubstitutionPolicy: 'TILE_SUBSTITUTION_POLICY_VISIBLE',
        labelRenderOrder: 'VECTOR_TILE_RENDER_ORDER_LAST'
    });
    transitLayer.onFeatureClick((event) => {
        // not consumed: the map's own tap then reaches the picker's flag, which would else stay and eat the next tap
        onTransitTileClicked(mapContext.featureClickData(event));
    });
    mapContext.innerDecoder.call('setStyleParameter', 'default_transit_color', DEFAULT_COLOR);
    if (add) {
        mapContext.addLayer(transitLayer, 'transit');
    }
}

// from the map's `vectorTileDecoderChanged` hook, not a decoder event: the decoder is destroyed by the change
function updateTransitLayer() {
    const oldLayer = transitLayer;
    if (!oldLayer) {
        return;
    }
    createTransitLayer(false);
    getMapContext().replaceLayer(oldLayer, transitLayer);
    oldLayer.destroy();
}

/** Loads the lines around what the map shows, unless the box held or being loaded has them. */
function loadViewBox() {
    const camera = getMapContext().getMap().camera();
    if (camera.zoom() < MIN_ZOOM) {
        return;
    }
    const bounds = fromBounds(camera.bounds());
    if (![...loadedBoxes.values()].some((loaded) => boxContains(loaded.box, bounds)) && !(loadingBox && boxContains(loadingBox, bounds))) {
        loadBox(boxAround(bounds, camera.zoom() < WIDE_VIEW_ZOOM ? WIDE_VIEW_MARGIN : VIEW_MARGIN));
    }
}

export function showTransitLines() {
    try {
        const mapContext = getMapContext();
        const camera = mapContext.getMap().camera();
        if (camera.zoom() < MIN_ZOOM) {
            showSnack({ message: lc('transit_lines_zoom_in') });
            return;
        }
        if (transitLayer) {
            transitLayer.visible(true);
        } else {
            createTransitLayer();
        }
        showingTransitLines.set(true);
        loadViewBox();
    } catch (error) {
        showError(error);
    }
}

export function hideTransitLines() {
    transitLayer?.visible(false);
    showingTransitLines.set(false);
}

registerMapModule('transitLines', {
    onMapDestroyed() {
        // a new map has none of what the old one held
        transitLayer = null;
        dataSource = null;
        loadedBoxes.clear();
        loadingBox = null;
        mapActivity.set(null);
        showingTransitLines.set(false);
    },
    vectorTileDecoderChanged() {
        updateTransitLayer();
    }
});

registerMapFeature({
    id: 'transitLine',
    // the line's own actions: a line is not a place to go to or to save
    claimsItem: isTransitLine,
    showsItemButtons: isTransitLine,
    leadingActions: (item) => (isTransitLine(item) ? ['transit_line_details', 'transit_line_timesheet'] : []),
    itemActions: (item) =>
        isTransitLine(item)
            ? [
                  {
                      id: 'transit_line_details',
                      text: 'mdi-format-list-bulleted',
                      tooltip: lc('transit_line_details'),
                      order: 10,
                      main: true,
                      leavesSearch: false,
                      onTap: () => showLine(item, 'LineDetails')
                  },
                  {
                      id: 'transit_line_timesheet',
                      text: 'mdi-calendar-clock-outline',
                      tooltip: lc('transit_line_timesheet'),
                      order: 20,
                      leavesSearch: false,
                      onTap: () => showLine(item, 'LineTimesheet')
                  }
              ]
            : []
});

registerMapFeature({
    id: 'transitLines',
    // in the place of the bar's dots: the lines, and which of them, in a popover
    sideButtons: derived([showingTransitLines], ([$showingTransitLines]) => [
        {
            id: 'transit_lines',
            order: 80,
            text: 'mdi-train-bus',
            tooltip: lc('lines'),
            isSelected: $showingTransitLines,
            onTap: async (_event, _button, anchor) => {
                try {
                    await (await import('~/features/trains/openTransitLinesMenu')).showTransitLinesPopover(anchor);
                } catch (error) {
                    showError(error);
                }
            }
        }
    ])
});
