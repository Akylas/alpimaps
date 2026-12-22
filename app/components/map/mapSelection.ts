import type { MassifLayer, MassifObject } from '@nativescript-community/ui-massifmaps/api';
import type { MassifMap } from '@nativescript-community/ui-massifmaps/api';
import { Color } from '@nativescript/core';
import type { Point as GeoJSONPoint } from 'geojson';
import { type Writable, get } from 'svelte/store';
import { isEInk } from '~/helpers/theme';
import type { ElementClickData, MapContext } from '~/mapModules/MapModule';
import type { LayerType } from '~/mapModules/layerStack';
import { getUserBitmapUrl } from '~/mapModules/UserLocationModule';
import type { IItem, Item } from '~/models/Item';
import { packageService } from '~/services/PackageService';
import { itemLock } from '~/stores/mapStore';
import { peakFinderActive } from '~/stores/terrainStore';
import { type MapPos, toPosition } from '~/utils/geo';
import { colors } from '../../variables';
import type { ZoomToItemOptions } from './mapCamera';

export interface MapSelectionDeps {
    mapContext: MapContext;
    selectedItem: Writable<Item>;
    getMap(): MassifMap;
    getItemModule(): { onItemSelected(item: IItem): unknown };
    addLayer(layer: MassifLayer, layerId: LayerType): unknown;
    /** the ring is an element of the map: a tap on it goes where the taps on the other elements go */
    onMarkerClicked(data: ElementClickData): boolean;
    endPendingFit(): void;
    zoomToItem(options: ZoomToItemOptions): void;
    /** raises the item sheet to the step a newly selected item opens on */
    peekItemSheet(options: { showCard?: string; showButtons: boolean }): void;
    closeItemSheet(): void;
    // the app's own: iOS has its native timers
    setTimeout(callback: () => unknown, delay: number): unknown;
}

/** The place or route the sheet is about: what the map highlights for it (the ring, the style's selected ids) and what a tap or a search selects. */
export function createMapSelection({ addLayer, closeItemSheet, endPendingFit, getItemModule, getMap, mapContext, onMarkerClicked, peekItemSheet, selectedItem, setTimeout, zoomToItem }: MapSelectionDeps) {
    let selectedOSMId: string;
    let selectedId: string;
    let selectedMapId: string;
    // parameterised on purpose: a bare MassifObject accepts ANY path, hiding read-only writes
    let selectedPosMarker: MassifObject<'massif::Marker'>;
    let localVectorLayer: MassifLayer<'massif::VectorLayer'>;
    let didIgnoreAlreadySelected = false;

    function getOrCreateLocalVectorLayer(position) {
        if (!localVectorLayer) {
            const localVectorDataSource = getMap().source('source.selection', { type: 'local', projection: { type: 'EPSG:4326' } });

            // a marker, not a point: drawn without depth, it sits on the terrain instead of above its drape lift
            // a light ring wider than a POI icon, so a selected POI shows through; plain black on e-ink
            const selectionColor = isEInk ? '#000000' : new Color(get(colors).colorPrimary).setAlpha(153).hex;
            const selectionFill = isEInk ? '#00000000' : new Color(get(colors).colorPrimary).setAlpha(36).hex;
            selectedPosMarker = getMap().object('element', 'element.selection', {
                type: 'marker',
                position: toPosition(position),
                style: {
                    type: 'marker',
                    size: 34,
                    clickSize: 0,
                    bitmap: { type: 'url', url: getUserBitmapUrl('ring', selectionColor, selectionFill) },
                    // this ring *is* the place, so centred like the user marker
                    anchorPointX: 0,
                    anchorPointY: 0,
                    causesOverlap: false,
                    hideIfOverlapped: false,
                    // lies on the ground like the point it replaces, rather than standing up to face the camera
                    orientationMode: 'BILLBOARD_ORIENTATION_GROUND',
                    scalingMode: 'BILLBOARD_SCALING_CONST_SCREEN_SIZE'
                }
            });
            localVectorDataSource.call('add', selectedPosMarker.handle);
            localVectorLayer = getMap().buildLayer('layer.selection', { type: 'elements', source: localVectorDataSource.id });
            // billboards draw after every layer, over the map's last labels: this puts the marker under them.
            // `trySet`: a no-op on an SDK without the property
            const selectionLayer: MassifLayer = localVectorLayer;
            selectionLayer.trySet('billboardsUnderLabels', true);
            localVectorLayer.onElementClick((e) => {
                e.consumed = onMarkerClicked(mapContext.elementClickData(e));
            });
            addLayer(localVectorLayer, 'selection');
        }
        return localVectorLayer;
    }

    /** the ring on a place, created with its layer the first time */
    function showMarkerAt(position: MapPos) {
        if (!selectedPosMarker) {
            getOrCreateLocalVectorLayer(position);
        } else {
            // the whole geometry: PointGeometry's `pos` is read-only
            selectedPosMarker.set('geometry', { type: 'point', pos: toPosition(position) });
            selectedPosMarker.set('visible', true);
        }
    }
    /** moves the ring without changing whether it shows */
    function moveMarkerTo(coordinates: [number, number]) {
        selectedPosMarker?.set('geometry', { type: 'point', pos: coordinates });
    }
    function hideMarker() {
        selectedPosMarker?.set('visible', false);
    }

    function setSelectedItem(item, updateProperties?) {
        // DEV_LOG && console.log('setSelectedItem', item?.id, Date.now());
        if (updateProperties) {
            item.properties = item.properties || {};
            Object.assign(item.properties, updateProperties);
        }
        selectedItem.set(item);
        getItemModule()?.onItemSelected(item);
    }
    async function selectItem({
        forceZoomOut = false,
        isFeatureInteresting = false,
        item,
        minZoom,
        peek = true,
        preventZoom = true,
        setMapSelected = false,
        setSelected = true,
        showButtons = false,
        showCard,
        showMarker = true,
        zoom,
        zoomDuration
    }: {
        item: IItem;
        showButtons?: boolean;
        showMarker?: boolean;
        showCard?: string;
        isFeatureInteresting?: boolean;
        peek?: boolean;
        setSelected?: boolean;
        setMapSelected?: boolean;
        preventZoom?: boolean;
        minZoom?: number;
        zoom?: number;
        zoomDuration?: number;
        forceZoomOut?: boolean;
    }) {
        try {
            // the peak finder has its own selection (the summit chip); anything else would raise the
            // item sheet behind chrome the mode hides
            if (get(peakFinderActive)) {
                return;
            }
            endPendingFit();
            if (isFeatureInteresting && setSelected && get(itemLock) && get(selectedItem)) {
                return;
            }
            didIgnoreAlreadySelected = false;
            if (isFeatureInteresting) {
                const isCurrentItem = item === get(selectedItem);
                // DEV_LOG && console.log('selectItem', setSelected, isCurrentItem, item.properties?.class, item.properties?.name, peek, setSelected, showButtons, Date.now());
                if (setSelected && isCurrentItem && !item) {
                    unselectItem(false);
                }
                const route = item?.route;
                const props = item.properties;
                if (peek) {
                    peekItemSheet({ showCard, showButtons });
                }
                if (setSelected) {
                    setSelectedItem(item);
                }
                if (setSelected && route) {
                    (async () => {
                        // DEV_LOG && console.log('selected_id', typeof route.osmid, route.osmid, typeof props.id, props.id, setSelected);
                        if (setMapSelected) {
                            selectedMapId = (route.osmid || props.osmid || props.id || props.name + props.class) + '';
                            // `selected_id` is the osm styles' (a string), `selected_osmid` Massif's routes' (a number)
                            mapContext.mapDecoder.call('setStyleParameters', { selected_id: selectedMapId, selected_osmid: /^\d+$/.test(selectedMapId) ? selectedMapId : '0' });
                            const styleParameters = {};
                            styleParameters['selected_osmid'] = '0';
                            styleParameters['selected_id_str'] = '0';
                            styleParameters['selected_id'] = '0';
                            mapContext.innerDecoder.call('setStyleParameters', styleParameters);
                        } else {
                            if (selectedMapId) {
                                mapContext.mapDecoder.call('setStyleParameters', { selected_id: '', selected_osmid: '0' });
                                selectedMapId = null;
                            }
                            // selected_osmid is for routes
                            // mapContext.mapDecoder.setStyleParameter('selected_id', '');
                            const styleParameters = {};
                            if (props.id !== undefined) {
                                selectedId = props.id;
                                selectedOSMId = undefined;
                                styleParameters['selected_osmid'] = '0';
                                if (typeof props.id === 'string') {
                                    styleParameters['selected_id_str'] = selectedId;
                                    styleParameters['selected_id'] = '0';
                                } else {
                                    styleParameters['selected_id_str'] = '0';
                                    styleParameters['selected_id'] = selectedId + '';
                                }
                            } else if (route.osmid !== undefined) {
                                if (typeof route.osmid === 'string') {
                                    selectedId = route.osmid;
                                    selectedOSMId = undefined;
                                    styleParameters['selected_id_str'] = selectedId + '';
                                    styleParameters['selected_osmid'] = '0';
                                    styleParameters['selected_id'] = '0';
                                } else {
                                    selectedId = undefined;
                                    selectedOSMId = route.osmid;
                                    styleParameters['selected_osmid'] = selectedOSMId + '';
                                    styleParameters['selected_id_str'] = '0';
                                    styleParameters['selected_id'] = '0';
                                }
                            }
                            mapContext.innerDecoder.call('setStyleParameters', styleParameters);
                        }

                        if (selectedPosMarker) {
                            selectedPosMarker.set('visible', false);
                        }
                    })();
                } else {
                    (async () => {
                        const geometry = item.geometry as GeoJSONPoint;
                        const position = { lat: geometry.coordinates[1], lon: geometry.coordinates[0] };
                        showMarkerAt(position);
                        if (!showMarker) {
                            selectedPosMarker.set('visible', false);
                        }
                        if (setMapSelected) {
                            // TODO: not enabled for now as really slow
                            DEV_LOG && console.log('mapDecoder selected_id', props.name + props.class);
                            // if (props.subclass) {
                            selectedMapId = props.name + props.class;
                            // `selected_id` is the osm styles' (a string), `selected_osmid` Massif's routes' (a number)
                            mapContext.mapDecoder.call('setStyleParameters', { selected_id: selectedMapId, selected_osmid: /^\d+$/.test(selectedMapId) ? selectedMapId : '0' });
                            // } else {
                            // mapContext.mapDecoder.setStyleParameter('selected_id', '');
                            // }
                        } else if (selectedMapId) {
                            mapContext.mapDecoder.call('setStyleParameters', { selected_id: '', selected_osmid: '0' });
                            selectedMapId = null;
                        }
                        if (setSelected) {
                            const styleParameters = {};
                            if (props.id !== undefined) {
                                selectedId = props.id;
                                if (typeof props.id === 'string') {
                                    styleParameters['selected_id_str'] = selectedId + '';
                                    styleParameters['selected_id'] = '0';
                                } else {
                                    styleParameters['selected_id'] = selectedId + '';
                                    styleParameters['selected_id_str'] = '';
                                }
                                styleParameters['selected_osmid'] = '0';
                            } else {
                                if (selectedOSMId !== undefined) {
                                    selectedOSMId = undefined;
                                    styleParameters['selected_osmid'] = '0';
                                }
                                if (selectedId !== undefined) {
                                    selectedId = undefined;
                                    // styleParameters['selected_osmid'] = '0';
                                    styleParameters['selected_id_str'] = '';
                                    styleParameters['selected_id'] = '0';
                                }
                            }
                            mapContext.innerDecoder.call('setStyleParameters', styleParameters);
                        }
                    })();
                }
                if (setSelected && !route) {
                    // independent lookups, so elevation doesn't wait on the much slower geocoder
                    if (props && 'ele' in props === false && packageService.hasElevation()) {
                        (async () => {
                            const geometry = item.geometry as GeoJSONPoint;
                            const position = { lat: geometry.coordinates[1], lon: geometry.coordinates[0] };
                            const ele = await packageService.getElevation(position);
                            if (ele && get(selectedItem)?.geometry === item.geometry) {
                                // DEV_LOG && console.log('found elevation', ele);
                                setSelectedItem(get(selectedItem), { ele });
                            }
                        })();
                    }
                    if (!props.address?.['city']) {
                        // off the selection tick: the offline geocoder opens its databases synchronously
                        // on first use, which would hold the item sheet back
                        setTimeout(async () => {
                            if (get(selectedItem)?.geometry !== item.geometry) {
                                return;
                            }
                            const address = await packageService.getItemAddress(item);
                            if (address && get(selectedItem)?.geometry === item.geometry) {
                                // DEV_LOG && console.log('found addresses', JSON.stringify(address));
                                const toUpdate = { address } as Record<string, any>;
                                if (address.name && !get(selectedItem).properties.name) {
                                    toUpdate.name = address.name;
                                }
                                setSelectedItem(get(selectedItem), toUpdate);
                            }
                        }, 0);
                    }
                    // if (props && 'timezone' in props === false) {
                    //     const geometry = item.geometry as GeoJSONPoint;
                    //     const position = { lat: geometry.coordinates[1], lon: geometry.coordinates[0] };
                    //     packageService.getTimezone(position).then((result) => {
                    //         DEV_LOG && console.log('getTimezone', position, result.getFeatureCount());
                    //         const tzid = result?.getFeature(0).properties['tzid'];
                    //         if (tzid) {
                    //             if (__ANDROID__) {
                    //                 const timezone = java.util.TimeZone.getTimeZone(tzid);
                    //                 const offset = timezone.getOffset(Date.now()) / 3600000;
                    //                 DEV_LOG && console.log('timezone', tzid, timezone.getDisplayName(), offset, dayjs.utc().utcOffset(offset).format('lll'));
                    //             }
                    //         }
                    //     });
                    // }
                }

                if (!preventZoom) {
                    zoomToItem({ item, zoom, minZoom, duration: zoomDuration, forceZoomOut });
                }
            } else {
                unselectItem();
            }
        } catch (error) {
            console.error(error, error.stack);
        }
    }

    function unselectItem(updateBottomSheet = true, forceUnlock = false) {
        // DEV_LOG && console.log('unselectItem', updateBottomSheet, !!get(selectedItem), new Error().stack);

        // the route being followed cannot be dropped: a map tap or a pan would otherwise leave
        // navigation running against an item nothing is showing anymore
        if (get(itemLock)) {
            if (forceUnlock) {
                itemLock.set(false);
            } else {
                return;
            }
        }
        if (!!get(selectedItem)) {
            // mapContext.mapDecoder.setStyleParameter('selected_id', '');
            setSelectedItem(null);
            if (selectedPosMarker) {
                selectedPosMarker.set('visible', false);
            }

            if (selectedMapId) {
                selectedMapId = null;
                mapContext.mapDecoder.call('setStyleParameters', { selected_id: '', selected_osmid: '0' });
            }
            const styleParameters = {};
            if (selectedOSMId !== undefined) {
                selectedOSMId = undefined;
                styleParameters['selected_osmid'] = '0';
            }
            if (selectedId !== undefined) {
                selectedId = undefined;
                styleParameters['selected_id'] = '0';
                styleParameters['selected_id_str'] = '';
            }
            mapContext.innerDecoder.call('setStyleParameters', styleParameters);
            if (updateBottomSheet) {
                closeItemSheet();
            }
        }
    }

    return {
        get didIgnoreAlreadySelected() {
            return didIgnoreAlreadySelected;
        },
        set didIgnoreAlreadySelected(value: boolean) {
            didIgnoreAlreadySelected = value;
        },
        hideMarker,
        moveMarkerTo,
        /** a new native map (an activity re-create): the ring and its layer died with the old one */
        reset() {
            selectedPosMarker = null;
            localVectorLayer = null;
        },
        selectItem,
        setSelectedItem,
        showMarkerAt,
        unselectItem
    };
}
