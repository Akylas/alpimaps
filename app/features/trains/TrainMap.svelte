<script lang="ts">
    // The small map of a train's page: the main map's base, the path of each train with a dot per stop, the train as a marker between two stops
    // (the path behind it dim, ahead of it solid) and a ring on the stop that was tapped. It is its own map: it zooms and pans in place.
    import * as api from '@nativescript-community/ui-massifmaps/api';
    import type { MassifMap, MassifObject, MassifSource } from '@nativescript-community/ui-massifmaps/api';
    import { Color, Utils } from '@nativescript/core';
    import { showError } from '@shared/utils/showError';
    import { onDestroy } from 'svelte';
    import { splitPathAt } from '~/features/trains/livePosition';
    import type { MapLeg } from '~/features/trains/trainStops';
    import { cloneLayerSpec, getMapContext } from '~/mapModules/MapModule';
    import { followNightLight } from '~/mapModules/features/terrain3dCelestial';
    import { uniqueMapId } from '~/mapModules/mapIds';
    import { getUserBitmapUrl } from '~/mapModules/UserLocationModule';
    import { type MapPos, geoJSONBounds, toPosition } from '~/utils/geo';
    import { colors } from '~/variables';

    export let legs: MapLeg[] = [];
    /** where the train is, on one of the legs */
    export let train: (MapPos & { legId: string }) | null = null;
    /** the stop you board, drawn bigger */
    export let boardingStopId: string = null;
    /** the stop picked in the list */
    export let selectedStop: MapPos | null = null;
    export let onStopTap: (stopId: string) => void = null;

    const trainId = uniqueMapId('train');
    const TILE_CACHE = 16 * 1024 * 1024;
    const FIT_MARGIN = 28;
    // the layers of the source, in the order they are created. A path is of the style's `directions` layer, as a journey on the main map: its width follows the zoom
    const STOPS_LAYER = 1;
    const PATH_LAYER = 2;
    const PATH_ID = 20260103;
    const DIMMED_ALPHA = 0.35;
    const MARKER_SIZE = 26;
    const RING_SIZE = 36;
    const STOP_ZOOM = 14;
    const mapContext = getMapContext();
    let massifMap: MassifMap;
    let stopNightLight: () => void;
    let source: MassifSource<'massif::GeoJSONVectorTileDataSource'>;
    let trainMarker: MassifObject<'massif::Point'>;
    let ringMarker: MassifObject<'massif::Point'>;
    // what the map made out of the main map's layers, released with it
    const owned: MassifObject[] = [];
    let framedKey: string;

    $: ({ colorPrimary } = $colors);

    function dimmed(color: string) {
        const { b, g, r } = new Color(color);
        return `rgba(${r},${g},${b},${DIMMED_ALPHA})`;
    }

    function features(): GeoJSON.Feature[] {
        return legs.flatMap((leg) => {
            const path = (coordinates: number[][], routeColor: string): GeoJSON.Feature => ({
                type: 'Feature',
                geometry: { type: 'LineString', coordinates },
                properties: { id: PATH_ID, class: 'transit', style: { color: routeColor } }
            });
            const cut = train?.legId === leg.id ? splitPathAt(leg.coordinates, train) : null;
            return [
                ...(cut ? [path(cut.behind, dimmed(leg.color)), path(cut.ahead, leg.color)] : [path(leg.coordinates, leg.color)]),
                ...leg.stops.map<GeoJSON.Feature>((stop) => ({
                    type: 'Feature',
                    geometry: { type: 'Point', coordinates: [stop.lon, stop.lat] },
                    properties: { id: stop.id, stopId: stop.id, name: stop.name, color: leg.color }
                }))
            ];
        });
    }

    function draw() {
        if (!source) {
            return;
        }
        const drawn = features();
        source.setGeoJSON(STOPS_LAYER, { type: 'FeatureCollection', features: drawn.filter((feature) => feature.geometry.type === 'Point') });
        source.setGeoJSON(PATH_LAYER, { type: 'FeatureCollection', features: drawn.filter((feature) => feature.geometry.type === 'LineString') });
        // the style draws the stop with this id white and bigger
        mapContext.innerDecoder.call('setStyleParameters', { selected_id_str: boardingStopId ?? '' });
        const first = legs.map((leg) => leg.id).join('|');
        if (first !== framedKey) {
            framedKey = first;
            fit();
        }
    }
    $: if (source) {
        // redrawn when any of these changes
        void [legs, train, boardingStopId];
        draw();
    }

    function place(marker: MassifObject<'massif::Point'>, position: MapPos | null) {
        if (!marker) {
            return;
        }
        if (position) {
            marker.set('geometry', { type: 'point', pos: toPosition(position) });
        }
        marker.set('visible', !!position);
    }
    $: place(trainMarker, train);
    $: place(ringMarker, selectedStop);

    function createMarker(id: string, kind: 'dot' | 'ring', color: string, inside: string, size: number) {
        const markerSource = massifMap.source(`source.${id}`, { type: 'local', projection: { type: 'EPSG:4326' } });
        const marker = massifMap.object('element', `element.${id}`, {
            type: 'point',
            position: toPosition({ lat: 0, lon: 0 }),
            visible: false,
            style: { type: 'point', size, clickSize: 0, bitmap: { type: 'url', url: getUserBitmapUrl(kind, color, inside) } }
        });
        markerSource.call('add', marker.handle);
        massifMap.addLayer(`layer.${id}`, { type: 'elements', source: markerSource.id });
        return marker;
    }

    function onMapReady(event) {
        massifMap = api.attach(event.object, { id: `map.${trainId}` });
        mapContext.setMapDefaultOptions(massifMap);
        stopNightLight = followNightLight(massifMap);
        massifMap.set('focusPointOffset', [0, 0]);
        try {
            let layers = mapContext.getLayers('map');
            if (layers.length === 0) {
                layers = mapContext.getLayers('customLayers');
            }
            layers.forEach((added, index) => {
                const spec = cloneLayerSpec(added.layer, owned);
                if (spec?.type === 'composite-vector') {
                    mapContext.mapModule('customLayers')?.attachTerrain(massifMap.addLayer(`layer.${trainId}.base${index}`, { ...spec, tileCacheCapacity: TILE_CACHE }));
                } else if (spec?.type === 'vector') {
                    massifMap.addLayer(`layer.${trainId}.base${index}`, { ...spec, tileCacheCapacity: TILE_CACHE });
                } else if (spec) {
                    massifMap.addLayer(`layer.${trainId}.base${index}`, spec);
                }
            });
            source = massifMap.source(`source.${trainId}`, { type: 'geojson', simplifyTolerance: 2, minZoom: 0, maxZoom: 24 });
            source.createLayer('routes');
            source.createLayer('directions');
            const layer = massifMap.addLayer(`layer.${trainId}`, {
                type: 'vector',
                source: source.id,
                style: mapContext.innerDecoder.id,
                labelBlendingSpeed: 0,
                layerBlendingSpeed: 0,
                labelRenderOrder: 'VECTOR_TILE_RENDER_ORDER_LAST',
                clickRadius: 20
            });
            layer.onFeatureClick((click) => {
                const { featureData } = mapContext.featureClickData(click);
                if (featureData?.stopId && onStopTap) {
                    onStopTap(featureData.stopId);
                }
            });
            ringMarker = createMarker(`${trainId}.ring`, 'ring', colorPrimary, 'rgba(0,0,0,0)', RING_SIZE);
            trainMarker = createMarker(`${trainId}.marker`, 'dot', colorPrimary, '#ffffff', MARKER_SIZE);
            place(trainMarker, train);
            place(ringMarker, selectedStop);
            draw();
        } catch (error) {
            showError(error);
        }
    }

    /** Every path of the page, or the one of `legId`, centred in the window. */
    export function fit(legId?: string) {
        if (!massifMap || !legs.length) {
            return;
        }
        const { height, width } = massifMap.size();
        if (!width) {
            return;
        }
        const margin = Utils.layout.toDevicePixels(FIT_MARGIN);
        const collection: GeoJSON.FeatureCollection = {
            type: 'FeatureCollection',
            features: legs.filter((leg) => !legId || leg.id === legId).map((leg) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: leg.coordinates } }))
        };
        massifMap.camera().fitBounds(geoJSONBounds(collection), { screen: { min: { x: margin, y: margin }, max: { x: width - margin, y: height - margin } }, resetRotation: true });
    }
    /** The window on a place, at the zoom it is at, or `STOP_ZOOM` when it shows the whole path. */
    export function moveTo(position: MapPos, zoom?: number) {
        if (!massifMap) {
            return;
        }
        const camera = massifMap.camera();
        camera.moveTo(toPosition(position), { zoom: zoom ?? Math.max(camera.zoom(), STOP_ZOOM), duration: 250 });
    }

    // the layers first, while the view is there: they share the main map's sources, which would keep them once the view is gone
    function dispose() {
        mapContext.innerDecoder.call('setStyleParameters', { selected_id_str: '' });
        if (!massifMap) {
            return;
        }
        const map = massifMap;
        massifMap = null;
        source = null;
        trainMarker = null;
        ringMarker = null;
        map.layers().clear();
        owned.forEach((object) => object.destroy());
        owned.length = 0;
        stopNightLight?.();
        map.destroy();
    }
    onDestroy(dispose);
</script>

<gridlayout {...$$restProps}>
    <massifmap claimTouches={true} on:mapReady={onMapReady} on:mapResized={() => fit()} useTextureView={true} zoom={8} />
</gridlayout>
