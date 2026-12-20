import { NoNetworkError } from '@akylas/nativescript-app-utils/error';
import { createOneTimeWorkerHandler } from '@akylas/nativescript-app-utils/worker/BaseWorkerHandler';
import { File } from '@nativescript/core';
import { showError } from '@shared/utils/showError';
import type { Feature, LineString } from 'geojson';
import { derived, get, writable } from 'svelte/store';
import type { StopLine } from '~/features/trains/lines';
import { transitousService } from '~/features/trains/TransitousService';
import { trainFollowService } from '~/features/trains/TrainFollowService';
import { createOverlayLayer } from '~/features/trains/overlayLayer';
import { DEFAULT_COLOR, type LineArea, ROUTE_TYPES, TRANSIT_MODES, type TransitMode, dedupeFeatures, featuresOfModes } from '~/features/trains/transitLinesData';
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

// What is asked from Transitous: fixed cells of a grid, so that the same place asks the same request, the one the disk
// cache has the answer of, whatever the zoom and the position. A cell is 0.1 x 0.08 degrees (about 8 x 9 km): the answer
// is mostly the long routes that cross it, so it hardly grows with the cell and a small one would ask the same again
const CELL_LON = 0.1;
const CELL_LAT = 0.08;
// the view is covered by the cells it touches; from this zoom a margin of half of it is too, so that a pan finds them
const VIEW_MARGIN = 0.5;
const MIN_ZOOM = 12;
const MARGIN_ZOOM = 14;
const MAX_KEPT_CELLS = 16;
// the cells asked at once: each answer is megabytes, which the worker reads one after the other
const CONCURRENT_CELLS = 2;
// a tap on a line is not on one of its stops
const TAPPED_LINE_RADIUS = 300;
const DEGREE_ROUNDING = 1e4;

export interface LineCell extends LineArea {
    key: string;
}

const roundDegrees = (degrees: number) => Math.round(degrees * DEGREE_ROUNDING) / DEGREE_ROUNDING;

function cellAt(latIndex: number, lonIndex: number): LineCell {
    const min = { lat: roundDegrees(latIndex * CELL_LAT), lon: roundDegrees(lonIndex * CELL_LON) };
    return { key: `${min.lat}:${min.lon}`, min, max: { lat: roundDegrees((latIndex + 1) * CELL_LAT), lon: roundDegrees((lonIndex + 1) * CELL_LON) } };
}

const centerOf = ({ max, min }: LineArea) => ({ lat: (min.lat + max.lat) / 2, lon: (min.lon + max.lon) / 2 });

const squaredDistance = (from: MapPos, to: MapPos) => (from.lat - to.lat) ** 2 + (from.lon - to.lon) ** 2;

/** The cells of the grid that `bounds` touch, `margin` of its size more on each side, the one of its middle first. */
export function cellsAround(bounds: MapBounds, margin = 0): LineCell[] {
    const { northeast, southwest } = bounds;
    const lonMargin = (northeast.lon - southwest.lon) * margin;
    const latMargin = (northeast.lat - southwest.lat) * margin;
    const cells: LineCell[] = [];
    for (let latIndex = Math.floor((southwest.lat - latMargin) / CELL_LAT); latIndex <= Math.floor((northeast.lat + latMargin) / CELL_LAT); latIndex++) {
        for (let lonIndex = Math.floor((southwest.lon - lonMargin) / CELL_LON); lonIndex <= Math.floor((northeast.lon + lonMargin) / CELL_LON); lonIndex++) {
            cells.push(cellAt(latIndex, lonIndex));
        }
    }
    const center = { lat: (southwest.lat + northeast.lat) / 2, lon: (southwest.lon + northeast.lon) / 2 };
    return cells.sort((first, second) => squaredDistance(centerOf(first), center) - squaredDistance(centerOf(second), center));
}

/** The keys of the cells held to let go when there are more than `max`: those the view needs stay, then the nearest to it. */
export function cellsToDrop(held: LineCell[], wanted: LineCell[], center: MapPos, max: number) {
    const wantedKeys = new Set(wanted.map((cell) => cell.key));
    const others = held.filter((cell) => !wantedKeys.has(cell.key)).sort((first, second) => squaredDistance(centerOf(first), center) - squaredDistance(centerOf(second), center));
    return others
        .slice(Math.max(0, max - wanted.length))
        .reverse()
        .map((cell) => cell.key);
}

// The answer is megabytes of JSON: it is read, cut down and joined in a worker, which answers the few lines that are left
const workerHandler = createOneTimeWorkerHandler({ onCreate: () => new Worker('~/features/trains/transitLinesWorker') });
let workerRequests = 0;

/** The lines running in a cell, whatever the time. */
export async function getCellFeatures(cell: LineCell) {
    const path = await transitousService.getRouteShapes({ min: cell.min, max: cell.max });
    try {
        const result = await workerHandler.sendMessageToWorker('getTransitLines', { path, areaKey: cell.key, area: { min: cell.min, max: cell.max } }, ++workerRequests);
        return (typeof result === 'string' ? JSON.parse(result) : result) as Feature<LineString>[];
    } finally {
        // the worker deletes it once read: this is for when it never got to
        if (File.exists(path)) {
            File.fromPath(path).removeSync();
        }
    }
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

const overlay = createOverlayLayer({
    id: 'transit',
    tileLayer: 'routes',
    slot: 'transit',
    // the SDK thins the paths itself, in tile pixels
    source: { minZoom: 0, maxZoom: 24, simplifyTolerance: 2 },
    layer: () => ({
        // every zoom: a layer out of its range is not redrawn, a line selected or unselected there would keep its old look
        visibleZoomRange: [0, 24],
        layerBlendingSpeed: 3,
        labelBlendingSpeed: 3,
        preloading: get(preloading),
        tileSubstitutionPolicy: 'TILE_SUBSTITUTION_POLICY_VISIBLE',
        labelRenderOrder: 'VECTOR_TILE_RENDER_ORDER_LAST'
    }),
    // not consumed: the map's own tap then reaches the picker's flag, which would else stay and eat the next tap
    onFeatureClick: (event) => onTransitTileClicked(getMapContext().featureClickData(event))
});
// The lines of the cells asked for stay in the source, the nearest to the view: a pan back finds them
const loadedCells = new Map<string, { cell: LineCell; features: Feature<LineString>[] }>();
const loadingCells = new Set<string>();
let wanted = { cells: [] as LineCell[], center: { lat: 0, lon: 0 } };
// a new map, or the lines hidden, has none of the answers still to come
let loadGeneration = 0;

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
        const { showTransitSheet } = await import('~/features/trains/showTransitSheet');
        await showTransitSheet({ id: view === 'LineDetails' ? 'line' : 'timetable', line, directionIndex: 0, position: item.properties.clickPosition }, getMapContext().getMainPage());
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
        layer: overlay.layer
    } as unknown as IItem);
}

function applyFeatures() {
    const features = featuresOfModes(
        dedupeFeatures([...loadedCells.values()].flatMap((loaded) => loaded.features)),
        get(shownTransitModes)
    );
    overlay.setFeatures(features);
}

shownTransitModes.subscribe(() => {
    if (overlay.layer && loadedCells.size) {
        applyFeatures();
    }
});

async function loadCell(cell: LineCell, generation: number) {
    loadingCells.add(cell.key);
    const start = Date.now();
    try {
        const features = await getCellFeatures(cell);
        // the map may be gone, or the lines hidden, while they came
        if (overlay.layer && generation === loadGeneration) {
            // one layer: the SDK draws only the first of the layers of a name in a tile, and the style reads `routes`
            loadedCells.set(cell.key, { cell, features });
            for (const key of cellsToDrop([...loadedCells.values()].map((loaded) => loaded.cell), wanted.cells, wanted.center, MAX_KEPT_CELLS)) {
                loadedCells.delete(key);
            }
            applyFeatures();
        }
        DEV_LOG && console.log('loadCell', cell.key, features.length, 'lines', Date.now() - start, 'ms');
    } finally {
        // a later load may have the cell again by now
        if (generation === loadGeneration) {
            loadingCells.delete(cell.key);
        }
    }
}

/** Asks the cells the map has not got, a few at a time, and shows each as it comes. */
async function loadCells(cells: LineCell[]) {
    const generation = loadGeneration;
    const pending = cells.filter((cell) => !loadedCells.has(cell.key) && !loadingCells.has(cell.key));
    if (!pending.length) {
        return;
    }
    mapActivity.set({ text: lc('loading_transit_lines'), progress: 0 });
    const errors: Error[] = [];
    await Promise.all(
        Array.from({ length: Math.min(CONCURRENT_CELLS, pending.length) }, async () => {
            for (let cell = pending.shift(); cell && generation === loadGeneration; cell = pending.shift()) {
                try {
                    await loadCell(cell, generation);
                } catch (error) {
                    DEV_LOG && console.error('loadCell', cell.key, error);
                    errors.push(error);
                }
            }
        })
    );
    if (generation !== loadGeneration) {
        return;
    }
    if (!loadingCells.size) {
        mapActivity.set(null);
    }
    // a cell that is not there is missing, that is all: it is only told when there is nothing to show of the view
    if (errors.length && !cells.some((cell) => loadedCells.has(cell.key))) {
        const failure = errors.find((error) => !(error instanceof NoNetworkError));
        if (failure) {
            showError(failure);
        } else {
            showSnack({ message: lc('transit_lines_offline_no_data') });
        }
    }
}

const setDefaultTransitColor = () => getMapContext().innerDecoder.call('setStyleParameter', 'default_transit_color', DEFAULT_COLOR);

// from the map's `vectorTileDecoderChanged` hook, not a decoder event: the decoder is destroyed by the change
function updateTransitLayer() {
    if (overlay.layer) {
        overlay.rebuildLayer();
        setDefaultTransitColor();
    }
}

/** Loads the cells the map shows, and the ones around it, unless they are held or being loaded. */
function loadViewCells() {
    const camera = getMapContext().getMap().camera();
    if (camera.zoom() < MIN_ZOOM) {
        return;
    }
    const bounds = fromBounds(camera.bounds());
    const cells = cellsAround(bounds, camera.zoom() < MARGIN_ZOOM ? 0 : VIEW_MARGIN);
    wanted = { cells, center: { lat: (bounds.southwest.lat + bounds.northeast.lat) / 2, lon: (bounds.southwest.lon + bounds.northeast.lon) / 2 } };
    loadCells(cells);
}

export function showTransitLines() {
    try {
        const mapContext = getMapContext();
        const camera = mapContext.getMap().camera();
        if (camera.zoom() < MIN_ZOOM) {
            showSnack({ message: lc('transit_lines_zoom_in') });
            return;
        }
        if (!overlay.layer) {
            overlay.build();
            setDefaultTransitColor();
        }
        overlay.layer.visible(true);
        showingTransitLines.set(true);
        loadViewCells();
    } catch (error) {
        showError(error);
    }
}

function cancelLoads() {
    loadGeneration++;
    loadingCells.clear();
    mapActivity.set(null);
}

export function hideTransitLines() {
    overlay.layer?.visible(false);
    showingTransitLines.set(false);
    cancelLoads();
}

registerMapModule('transitLines', {
    onMapDestroyed() {
        // a new map has none of what the old one held
        overlay.forget();
        loadedCells.clear();
        cancelLoads();
        showingTransitLines.set(false);
    },
    // the view moved: the lines of where it is now
    onMapStable() {
        if (get(showingTransitLines)) {
            loadViewCells();
        }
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
    sideButtons: derived([showingTransitLines, trainFollowService.followedIds], ([$showingTransitLines, $followedIds]) => [
        {
            id: 'transit_lines',
            order: 80,
            text: 'mdi-train-bus',
            tooltip: lc('lines'),
            isSelected: $showingTransitLines,
            badge: $followedIds.length,
            // a long press shows the lines around, or hides them: the menu is for the modes and the followed trains
            onLongPress: () => (get(showingTransitLines) ? hideTransitLines() : showTransitLines()),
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
