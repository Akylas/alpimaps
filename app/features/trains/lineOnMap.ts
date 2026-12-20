import { visibleMapScreen } from '~/features/trains/transitSheet';
import { createOverlayLayer } from '~/features/trains/overlayLayer';
import { getMapContext } from '~/mapModules/MapModule';
import { type MapPos, geoJSONBounds } from '~/utils/geo';
import { colors } from '~/variables';
import { get } from 'svelte/store';

/** A stop of the line drawn: `id` is what `focusStopOnMap` selects. */
export interface LineStop extends MapPos {
    id: string;
    name: string;
}

const overlay = createOverlayLayer({
    id: 'transitLine',
    tileLayer: 'routes',
    slot: 'search',
    source: { minZoom: 0, maxZoom: 24 },
    layer: () => ({ layerBlendingSpeed: 0, labelBlendingSpeed: 0 })
});
let selecting = false;
/** what is drawn, so a train can be added to it */
let drawn: GeoJSON.Feature[] = [];
/** the id the style draws as the selected stop: a white, bigger dot */
const TRAIN_ID = 'train';
/** Half the side of the box fitted round a stop, in degrees: about zoom 16. */
const STOP_BOX = 0.0015;

function stopFeatures(stops: LineStop[], color: string): GeoJSON.Feature[] {
    return stops.map<GeoJSON.Feature>((stop) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [stop.lon, stop.lat] },
        properties: { id: stop.id, name: stop.name, color }
    }));
}

function draw(features: GeoJSON.Feature[]) {
    drawn = features;
    overlay.setFeatures(features);
}

/** Draws the line on the main map (its path and its stops) and fits it above the sheet. */
export function showLineOnMap({ id, color, coordinates, stops, fit = true }: { id: string; color?: string; coordinates: number[][]; stops: LineStop[]; fit?: boolean }) {
    clearLineOnMap();
    const lineColor = color ?? get(colors).colorPrimary;
    // no name or ref on the path: the style would draw a shield on it, the page's header says which line it is
    const features: GeoJSON.Feature[] = [
        ...stopFeatures(stops, lineColor),
        { type: 'Feature', geometry: { type: 'LineString', coordinates }, properties: { route_id: id, route_color: lineColor, color: lineColor } }
    ];
    draw(features);
    if (fit) {
        getMapContext()
            .getMap()
            .camera()
            .fitBounds(geoJSONBounds({ type: 'FeatureCollection', features }), { screen: visibleMapScreen(), duration: 200 });
    }
}

/** Draws the stops of a train whose path is drawn by another layer. */
export function showStopsOnMap(stops: LineStop[], color?: string) {
    clearLineOnMap();
    draw(stopFeatures(stops, color ?? get(colors).colorPrimary));
}

/** Marks where a train is, over what is drawn; `null` takes the mark away. */
export function setTrainOnMap(position: MapPos | null) {
    const others = drawn.filter((feature) => feature.properties?.id !== TRAIN_ID);
    if (position) {
        selecting = true;
        getMapContext().innerDecoder.call('setStyleParameters', { selected_id_str: TRAIN_ID });
        draw([...others, { type: 'Feature', geometry: { type: 'Point', coordinates: [position.lon, position.lat] }, properties: { id: TRAIN_ID, color: get(colors).colorPrimary } }]);
    } else if (others.length !== drawn.length) {
        draw(others);
    }
}

/** Moves the map to a stop of the line and marks it. `null`: no stop is marked. */
export function focusStopOnMap(stop: LineStop | null) {
    const mapContext = getMapContext();
    selecting = !!stop;
    mapContext.innerDecoder.call('setStyleParameters', { selected_id_str: stop ? stop.id + '' : '' });
    if (stop) {
        // a small box round the stop fitted above the sheet: a move would centre it behind the sheet
        const bounds: [[number, number], [number, number]] = [
            [stop.lon - STOP_BOX, stop.lat - STOP_BOX],
            [stop.lon + STOP_BOX, stop.lat + STOP_BOX]
        ];
        mapContext.getMap().camera().fitBounds(bounds, { screen: visibleMapScreen(), duration: 200 });
    }
}

/** Takes the line off the map. */
export function clearLineOnMap() {
    if (selecting) {
        selecting = false;
        getMapContext().innerDecoder.call('setStyleParameters', { selected_id_str: '' });
    }
    drawn = [];
    overlay.clear();
}
