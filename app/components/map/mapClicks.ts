import type { MassifMap } from '@nativescript-community/ui-massifmaps/api';
import type { MassifMap as MassifMapView } from '@nativescript-community/ui-massifmaps/ui';
import { Utils } from '@nativescript/core';
import { showError } from '@shared/utils/showError';
import { type Writable, get } from 'svelte/store';
import { ClickType, type ElementClickData, type FeatureClickData, type MapClickData, type MapContext } from '~/mapModules/MapModule';
import { FeaturePicker, clearIgnoreNextMapClick, consumeIgnoreNextMapClick, isOverlayPickerPending } from '~/mapModules/featurePicker';
import { featureShowsItemButtons } from '~/mapModules/mapFeatures';
import { showMapPointMenu } from '~/mapModules/mapPointMenu';
import type { IItem, Item } from '~/models/Item';
import { isLensFeature } from '~/routeFeatures/lens/sections';
import { type MapPos, toPosition } from '~/utils/geo';
import type { createMapSelection } from './mapSelection';

export interface MapClicksDeps {
    mapContext: MapContext;
    selectedItem: Writable<Item>;
    selection: ReturnType<typeof createMapSelection>;
    getMap(): MassifMap;
    getMapView(): MassifMapView;
    getItemModule(): { getFeature(id: unknown): IItem };
    getBottomSheetInner(): { showActionsMenu(view: MassifMapView, point: { x: number; y: number }): Promise<unknown> };
    unFocusSearch(): void;
}

/** What a tap, a long press or a right click on the map, a feature or an element of it does: the modules first, then the selection. */
export function createMapClicks({ getBottomSheetInner, getItemModule, getMap, getMapView, mapContext, selectedItem, selection, unFocusSearch }: MapClicksDeps) {
    const { selectItem } = selection;

    function onMainMapClicked(e: { data: MapClickData }) {
        const { clickType, position } = e.data;
        // DEV_LOG && console.log('onMainMapClicked', clickType, JSON.stringify(position), ignoreNextMapClick);
        // handleClickedFeatures(position);
        if (consumeIgnoreNextMapClick()) {
            return;
        }
        unFocusSearch();
        if (selection.didIgnoreAlreadySelected) {
            selection.didIgnoreAlreadySelected = false;
            return;
        }
        const handledByModules = mapContext.runOnModules('onMapClicked', e);
        // console.log('mapTile', latLngToTileXY(position.lat, position.lon, getMap().zoom), clickType === ClickType.SINGLE, handledByModules, !!selectedItem);
        if (!handledByModules && clickType === ClickType.SINGLE) {
            selectItem({ item: { geometry: { type: 'Point', coordinates: [position.lon, position.lat] }, properties: {} }, isFeatureInteresting: !get(selectedItem) });
        } else if (!handledByModules && clickType === ClickType.LONG) {
            showLongPressMenu(position);
        }
    }
    // a long press: a pin where it is, and what can be done there. While a route is edited the directions panel takes it as a waypoint instead
    async function showLongPressMenu(position: MapPos) {
        try {
            const screenPoint = getMap().camera().mapToScreen(toPosition(position));
            selection.showMarkerAt(position);
            await showMapPointMenu(position, getMapView(), { x: Utils.layout.toDeviceIndependentPixels(screenPoint.x), y: Utils.layout.toDeviceIndependentPixels(screenPoint.y) });
        } catch (error) {
            showError(error);
        } finally {
            // the pin stays only on the place that got selected
            const current = get(selectedItem);
            if (current?.geometry?.type === 'Point' && !current.route) {
                selection.moveMarkerTo(current.geometry.coordinates as [number, number]);
            } else {
                selection.hideMarker();
            }
        }
    }
    // right-click selects the place under the cursor and lists what the sheet can do with it, there
    async function onMapSecondaryClick(point: { x: number; y: number }, position: MapPos) {
        try {
            unFocusSearch();
            await selectItem({ item: { geometry: { type: 'Point', coordinates: [position.lon, position.lat] }, properties: {} }, isFeatureInteresting: true });
            await getBottomSheetInner()?.showActionsMenu(getMapView(), point);
        } catch (error) {
            showError(error);
        }
    }

    const routePicker = new FeaturePicker({
        id: 'routes',
        key: (item) => item.route.osmid,
        label: (item) => item.properties.name,
        select: (item) => selectItem({ item, isFeatureInteresting: true, setMapSelected: true })
    });

    // These three handlers must return a real boolean: `e.consumed` goes to native as a Boolean and
    // `undefined` unboxes to null, crashing the UI thread (`runOnModules` returns `unknown`).
    function onVectorTileClicked(data: FeatureClickData): boolean {
        DEV_LOG && console.log('onVectorTileClicked', data);
        if (isOverlayPickerPending()) {
            return false;
        }
        const { clickType, featureData, featureGeometry, featureId, featureLayerName, featurePosition, layer, position } = data;

        const handledByModules = !!mapContext.runOnModules('onVectorTileClicked', data);
        DEV_LOG &&
            console.log(
                'onVectorTileClicked',
                clickType,
                featureLayerName,
                featureId,
                featureData.class,
                featureData.subclass,
                // featureData,
                JSON.stringify(position),
                JSON.stringify(featurePosition),
                handledByModules
            );
        if (!handledByModules && clickType === ClickType.SINGLE) {
            const currentProperties = get(selectedItem)?.properties;
            const currentGeometry = get(selectedItem)?.geometry;
            if (
                !!get(selectedItem) &&
                (selection.didIgnoreAlreadySelected ||
                    (currentProperties && featureData.osmid && featureData.osmid === currentProperties.osmid) ||
                    featureId === currentProperties.id ||
                    (featureData.name === currentProperties.name &&
                        currentGeometry &&
                        currentGeometry.type === 'Point' &&
                        currentGeometry.coordinates[1] === featurePosition.lat &&
                        currentGeometry.coordinates[0] === featurePosition.lon))
            ) {
                selection.didIgnoreAlreadySelected = true;
                return false;
            }
            featureData.layer = featureLayerName;
            if (featureLayerName === 'route') {
                DEV_LOG && console.log('handling route ');
                const added = routePicker.add({
                    properties: {
                        ...featureData
                    },
                    _nativeGeometry: featureGeometry,
                    route: {
                        osmid: featureData.osmid || featureData.ref || featureData.name
                    },
                    layer
                });
                return false;
            }

            //    const isFeatureInteresting = featureLayerName === 'poi' || featureLayerName === 'mountain_peak' || featureLayerName === 'housenumber' || (!!featureData.name && !selectedRoutes);
            const isFeatureInteresting = !routePicker.pending;
            // DEV_LOG && console.log('isFeatureInteresting', featureLayerName, featureData.name, isFeatureInteresting, featureGeometry.constructor.name, featurePosition, position);
            if (isFeatureInteresting) {
                clearIgnoreNextMapClick();
                routePicker.cancel();
                const result: IItem = {
                    properties: { featureId, ...featureData },
                    geometry: {
                        type: 'Point',
                        // GeoJSON geometry: test its `type`, not its constructor name
                        coordinates: isFeatureInteresting && !/Line|Polygon/.test(featureGeometry?.type ?? '') ? [featurePosition.lon, featurePosition.lat] : [position.lon, position.lat]
                    }
                };
                selectItem({
                    item: result,
                    isFeatureInteresting,
                    showButtons: featureShowsItemButtons(result),
                    setMapSelected: /park|water_name|waterway/.test(featureLayerName)
                });
            }
            unFocusSearch();
            // if (isFeatureInteresting && showClickedFeatures) {
            //     selection.didIgnoreAlreadySelected = true;
            //     return false;
            // }
            // return true to only look at first vector found
            return isFeatureInteresting;
        }
        return handledByModules;
    }
    function onVectorElementClicked(data: ElementClickData): boolean {
        const { clickType, elementPosition, metaData, position } = data;
        DEV_LOG && console.log('onVectorElementClicked', clickType, position, metaData);
        Object.keys(metaData).forEach((k) => {
            if (metaData[k][0] === '{' || metaData[k][0] === '[') {
                metaData[k] = JSON.parse(metaData[k]);
            }
        });

        const handledByModules = mapContext.runOnModules('onVectorElementClicked', data);
        // if (DEV_LOG) {
        //     console.log('handledByModules', handledByModules);
        // }
        if (!!metaData.instruction) {
            return true;
        }
        if (!handledByModules && clickType === ClickType.SINGLE && Object.keys(metaData).length > 0) {
            const item: IItem = {
                geometry: {
                    type: 'Point',
                    coordinates: [elementPosition.lon, elementPosition.lat]
                },
                properties: metaData
            };
            // }
            if (item.id && get(selectedItem) && get(selectedItem).id === item.id) {
                return true;
            }
            // if (item.properties?.route) {
            //     item.properties.route.positions = (element as Line<LatLonKeys>).getPoses() as any;
            // }
            selectItem({ item, isFeatureInteresting: true });
            unFocusSearch();
            return true;
        }
        return !!handledByModules;
    }
    function onVectorTileElementClicked(data: FeatureClickData): boolean {
        const { clickType, featureData, featurePosition, position } = data;
        DEV_LOG && console.log('onVectorTileElementClicked', clickType, position, featurePosition, featureData.id);
        // a slice or a plate of the lens is not an item: the lens card of the selected route reads the tap
        if (isLensFeature(featureData)) {
            mapContext.runOnModules('onVectorTileElementClicked', data);
            return true;
        }
        const feature = getItemModule().getFeature(featureData.id);
        if (!feature) {
            return false;
        }
        // Object.keys(feature.properties).forEach((k) => {
        //     if (feature.properties[k][0] === '{' || feature.properties[k][0] === '[') {
        //         feature.properties[k] = JSON.parse(feature.properties[k]);
        //     }
        // });
        const handledByModules = !!mapContext.runOnModules('onVectorTileElementClicked', data);
        // if (DEV_LOG) {
        //     console.log('handledByModules', handledByModules);
        // }
        if (!!featureData.instruction) {
            return true;
        }
        DEV_LOG && console.log('onVectorTileElementClicked', clickType, JSON.stringify(position), JSON.stringify(featurePosition), featureData.id, handledByModules, get(selectedItem)?.id);
        if (!handledByModules && clickType === ClickType.SINGLE) {
            const item: IItem = feature;
            // }
            if (item.id && get(selectedItem) && get(selectedItem).id === item.id) {
                return true;
            }
            // if (item.properties?.route) {
            //     item.properties.route.positions = (element as Line<LatLonKeys>).getPoses() as any;
            // }
            selectItem({ item, isFeatureInteresting: true });
            unFocusSearch();
            return true;
        }
        return handledByModules;
    }

    return { onMainMapClicked, onMapSecondaryClick, onVectorElementClicked, onVectorTileClicked, onVectorTileElementClicked };
}
