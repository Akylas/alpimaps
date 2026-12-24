<script lang="ts">
    // The small map of an item's page and of its form: the main map's base and the item alone, in the inner style, so a colour or an icon
    // changed in the form shows at once. It frames a route, or a place at `zoom`.
    import * as api from '@nativescript-community/ui-massifmaps/api';
    import type { MassifMap, MassifObject, MassifSource } from '@nativescript-community/ui-massifmaps/api';
    import type { MassifMap as MassifMapView } from '@nativescript-community/ui-massifmaps/ui';
    import { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { ApplicationSettings, type TouchGestureEventData, Utils } from '@nativescript/core';
    import { showError } from '@shared/utils/showError';
    import { onDestroy } from 'svelte';
    import { refitOnceDrawn } from '~/components/ui/mapRefit';
    import { cloneLayerSpec, getMapContext } from '~/mapModules/MapModule';
    import type { IItem } from '~/models/Item';
    import { toBounds } from '~/utils/geo';

    export let item: IItem;
    /** what the form changed: it is drawn over the item's properties */
    export let changes: Record<string, unknown> = {};
    /** the name of its registry entries: two item maps can live at once (the page and its form) */
    export let id: string;
    export let zoom = 14;

    const TILE_CACHE = 16 * 1024 * 1024;
    const FIT_MARGIN = 20;
    const mapContext = getMapContext();
    let massifMap: MassifMap;
    let source: MassifSource<'massif::GeoJSONVectorTileDataSource'>;
    let mapView: NativeViewElementNode<MassifMapView>;
    const refit = refitOnceDrawn(() => frame());
    // what the map made out of the main map's layers, released with it
    const owned: MassifObject[] = [];

    function draw() {
        source?.setGeoJSON(1, {
            type: 'FeatureCollection',
            features: [{ type: 'Feature', id: item.id, properties: { ...item.properties, ...changes }, geometry: item.geometry }]
        });
    }
    $: if (source && item) {
        draw();
    }
    $: if (source && changes) {
        draw();
    }

    function onMapReady(event) {
        massifMap = api.attach(event.object, { id: `map.${id}` });
        mapContext.setMapDefaultOptions(massifMap);
        // the main map's focus insets are not this map's: it looks at its own centre
        massifMap.set('focusPointOffset', [0, 0]);
        try {
            let layers = mapContext.getLayers('map');
            if (layers.length === 0) {
                layers = mapContext.getLayers('customLayers');
            }
            layers.forEach((added, index) => {
                const spec = cloneLayerSpec(added.layer, owned);
                if (spec?.type === 'composite-vector') {
                    mapContext.mapModule('customLayers')?.attachTerrain(massifMap.addLayer(`layer.${id}.base${index}`, { ...spec, tileCacheCapacity: TILE_CACHE }));
                } else if (spec?.type === 'vector') {
                    massifMap.addLayer(`layer.${id}.base${index}`, { ...spec, tileCacheCapacity: TILE_CACHE });
                } else if (spec) {
                    massifMap.addLayer(`layer.${id}.base${index}`, spec);
                }
            });
            source = massifMap.source(`source.${id}`, { type: 'geojson', simplifyTolerance: 2, minZoom: 0, maxZoom: 24 });
            source.createLayer('items');
            massifMap.addLayer(`layer.${id}`, {
                type: 'vector',
                source: source.id,
                style: mapContext.innerDecoder.id,
                labelBlendingSpeed: 0,
                layerBlendingSpeed: 0,
                labelRenderOrder: 'VECTOR_TILE_RENDER_ORDER_LAST',
                clickRadius: ApplicationSettings.getNumber('route_click_radius', 16)
            });
            if (massifMap.size().width) {
                refit.onLayout();
            }
        } catch (error) {
            showError(error);
        }
    }

    // stored as an array or as the text of one, with or without its brackets
    function parseExtent(extent: unknown): [number, number, number, number] | null {
        const value: unknown = typeof extent === 'string' ? JSON.parse(extent[0] === '[' ? extent : `[${extent}]`) : extent;
        return Array.isArray(value) && value.length === 4 ? [value[0], value[1], value[2], value[3]] : null;
    }

    function frame() {
        if (!massifMap || !item?.geometry) {
            return;
        }
        if (item.route) {
            const { height, width } = massifMap.size();
            const margin = Utils.layout.toDevicePixels(FIT_MARGIN);
            const screen = { min: { x: margin, y: margin }, max: { x: width - margin, y: height - margin } };
            const camera = massifMap.camera();
            if (item.properties?.zoomBounds) {
                camera.fitBounds(toBounds(item.properties.zoomBounds), { screen, resetRotation: true });
            } else {
                const extent = parseExtent(item.properties?.extent);
                if (extent) {
                    camera.fitBounds(
                        [
                            [extent[0], extent[1]],
                            [extent[2], extent[3]]
                        ],
                        { screen, integerZoom: true, resetRotation: true }
                    );
                }
            }
        } else if (item.geometry.type === 'Point') {
            // the main map's focus insets (its item sheet) must not move this map's centre
            massifMap.set('focusPointOffset', [0, 0]);
            // AnyPosition doesn't accept GeoJSON's plain number[]
            massifMap.camera().moveTo({ lat: item.geometry.coordinates[1], lon: item.geometry.coordinates[0] }, { zoom });
        }
    }

    // the map sits in a page that scrolls: a drag that starts on it moves the map, not the page
    function claimTouch(args: TouchGestureEventData) {
        if (__ANDROID__ && args.action === 'down') {
            const view: android.view.View = args.view?.nativeViewProtected;
            view?.getParent()?.requestDisallowInterceptTouchEvent(true);
        }
    }

    function release(what: string, run: () => void) {
        try {
            run();
        } catch (error) {
            console.error('ItemMap release', what, error);
        }
    }
    // the layers first, while the view is there: they share the main map's sources, which would keep them once the view is gone
    function dispose() {
        if (!massifMap) {
            return;
        }
        const map = massifMap;
        massifMap = null;
        source = null;
        if (mapView?.nativeView?.nativeViewProtected) {
            release('layers', () => map.layers().clear());
        }
        owned.forEach((object) => release('source', () => object.destroy()));
        owned.length = 0;
        release('map', () => map.destroy());
    }
    onDestroy(dispose);
</script>

<gridlayout {...$$restProps}>
    <massifmap bind:this={mapView} useTextureView={true} {zoom} on:mapReady={onMapReady} on:touch={claimTouch} on:layoutChanged={refit.onLayout} on:mapIdle={refit.onIdle} />
</gridlayout>
