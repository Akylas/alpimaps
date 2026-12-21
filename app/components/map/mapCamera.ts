import type { MassifMap } from '@nativescript-community/ui-massifmaps/api';
import { ApplicationSettings, Utils } from '@nativescript/core';
import { Screen } from '@nativescript/core/platform';
import { debounce } from '@nativescript/core/utils';
import { getFocusInsets, viewportOf } from '~/mapModules/focusInsets';
import type { IItem } from '~/models/Item';
import { type MapPos, fromPosition, geometryBounds, getBoundsZoomLevel, toBounds } from '~/utils/geo';
import { clearTimeout, setTimeout } from '~/utils/utils';

export interface ZoomToItemOptions {
    item: IItem;
    zoom?: number;
    minZoom?: number;
    duration?;
    forceZoomOut?: boolean;
    followInsets?: boolean;
}
// the sheet and panel resting states are decided a few frames after the fit: refit until they settle
const FOLLOW_INSETS_WINDOW = 800;
/** dp. A fit keeps this far from the free area's edges: the start and end flags of a route stay in view */
const FIT_PADDING = 40;

/** What the map shows: fits an item in the area the sheets leave free, and keeps the camera between sessions. */
export function createMapCamera({ getMap, getWindowInsetTop }: { getMap(): MassifMap; getWindowInsetTop(): number }) {
    let pendingFit: ZoomToItemOptions = null;
    let pendingFitTimer;
    function endPendingFit() {
        clearTimeout(pendingFitTimer);
        pendingFit = null;
    }
    /** Fits again what the last `followInsets` fit asked for: the free area just changed. */
    function refitPending() {
        if (pendingFit) {
            zoomToItem(pendingFit);
        }
    }

    // never closer to an edge than the widget band under the status bar and the side margins
    function getMapViewPort() {
        const { height, width } = getMap().size();
        const viewPort = viewportOf({ width: Utils.layout.toDeviceIndependentPixels(width), height: Utils.layout.toDeviceIndependentPixels(height) }, getFocusInsets(), {
            top: getWindowInsetTop() + 90,
            bottom: 0,
            left: 40,
            right: 40
        });
        return {
            left: Utils.layout.toDevicePixels(viewPort.left),
            top: Utils.layout.toDevicePixels(viewPort.top),
            width: Utils.layout.toDevicePixels(viewPort.width),
            height: Utils.layout.toDevicePixels(viewPort.height)
        };
    }

    function zoomToItem(options: ZoomToItemOptions) {
        const { duration = 200, followInsets = false, forceZoomOut = false, item, minZoom, zoom } = options;
        endPendingFit();
        if (followInsets) {
            pendingFit = options;
            pendingFitTimer = setTimeout(endPendingFit, FOLLOW_INSETS_WINDOW);
        }
        const viewPort = getMapViewPort();
        // DEV_LOG && console.log('zoomToItem', viewPort, item.properties?.zoomBounds, item.properties?.extent, !!item.route);
        const padding = Utils.layout.toDevicePixels(FIT_PADDING);
        const screen = {
            min: { x: viewPort.left + padding, y: viewPort.top + padding },
            max: { x: viewPort.left + viewPort.width - padding, y: viewPort.top + viewPort.height - padding }
        };
        const camera = getMap().camera();
        if (item.properties?.zoomBounds) {
            const zoomLevel = getBoundsZoomLevel(item.properties.zoomBounds, {
                width: Screen.mainScreen.widthDIPs,
                height: Screen.mainScreen.widthDIPs
            });
            if (forceZoomOut || camera.zoom() < zoomLevel) {
                camera.fitBounds(toBounds(item.properties.zoomBounds), { screen, resetRotation: true, duration });
            }
        } else if (item.properties?.extent) {
            let extent: [number, number, number, number] = item.properties.extent as [number, number, number, number];
            if (typeof extent === 'string') {
                if (extent[0] !== '[') {
                    extent = `[${extent as string}]` as any;
                }
                extent = JSON.parse(extent as any);
            }
            camera.fitBounds(
                [
                    [extent[0], extent[1]],
                    [extent[2], extent[3]]
                ],
                { screen, integerZoom: true, resetRotation: true, duration: 200 }
            );
        } else if (item.route) {
            const bounds = geometryBounds(item.geometry);
            if (bounds) {
                camera.fitBounds(toBounds(bounds), { screen, integerZoom: true, resetRotation: true, duration: 200 });
            }
        } else if (item.geometry.type === 'Point') {
            // one move rather than a zoom animation racing a position animation
            const target = item.geometry.coordinates as [number, number];
            camera.moveTo(target, { zoom: zoom ?? (minZoom ? Math.max(minZoom, camera.zoom()) : undefined), duration });
        }
        // DEV_LOG && console.log('zoomToItem done ');
    }

    const saveCameraState = debounce(function () {
        if (!getMap()) {
            return;
        }
        const camera = getMap().camera();
        ApplicationSettings.setNumber('mapZoom', camera.zoom());
        ApplicationSettings.setNumber('mapBearing', camera.rotation());
        ApplicationSettings.setString('mapFocusPos', JSON.stringify(fromPosition(camera.position())));
    }, 500);

    /** The camera of the last session, in ONE move: position, zoom and rotation set separately animate against each other. */
    function restoreCamera() {
        const pos = JSON.parse(ApplicationSettings.getString('mapFocusPos', '{"lat":45.2012,"lon":5.7222}')) as MapPos;
        const zoom = ApplicationSettings.getNumber('mapZoom', 10);
        const bearing = ApplicationSettings.getNumber('mapBearing', 0);
        getMap().camera().moveTo(pos, { zoom, rotation: bearing });
        return { pos, zoom, bearing };
    }

    return { endPendingFit, getMapViewPort, refitPending, restoreCamera, saveCameraState, zoomToItem };
}
