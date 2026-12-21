import type { MassifMap } from '@nativescript-community/ui-massifmaps/api';
import type { ClickType, MapClickData, MapContext, MapMoveReason } from '~/mapModules/MapModule';
import { fromPosition } from '~/utils/geo';

export interface MapEventsDeps {
    mapContext: MapContext;
    unFocusSearch(): void;
    endPendingFit(): void;
    saveCameraState(): void;
    onMapClicked(event: { data: MapClickData }): void;
    onRotationChanged(rotation: number): void;
}

/**
 * Forwards the map's events to the modules. `map.moved` fires above frame rate during a drag, hence the throttle.
 * The camera is saved on `map.stable` (once per movement), not `map.idle`, which also fires when tiles finish loading.
 */
export function subscribeToMapEvents(map: MassifMap, { endPendingFit, mapContext, onMapClicked, onRotationChanged, saveCameraState, unFocusSearch }: MapEventsDeps) {
    let mapMoved = false;
    map.subscribe(
        'map.moved',
        (e) => {
            mapContext.runOnModules('onMapMove', { data: { reason: e.reason as MapMoveReason } });
            mapMoved = true;
            onRotationChanged(Math.round(map.camera().rotation() * 100) / 100);
        },
        { throttle: 100 }
    );
    map.onInteraction((e) => {
        // an interaction is by definition the user: the SDK only raises it from the touch pipeline
        if (!mapMoved) {
            unFocusSearch();
        }
        endPendingFit();
        mapContext.runOnModules('onMapInteraction', {
            data: {
                panAction: e.panAction,
                zoomAction: e.zoomAction,
                rotateAction: e.rotateAction,
                tiltAction: e.tiltAction,
                animationStarted: e.animationStarted
            }
        });
        mapMoved = true;
    });
    map.onStable((e) => {
        if (mapMoved) {
            mapMoved = false;
            saveCameraState();
        }
        mapContext.runOnModules('onMapStable', { data: { reason: e.reason as MapMoveReason } });
    });
    map.onIdle((e) => mapContext.runOnModules('onMapIdle', e));
    map.onClick((e) => onMapClicked({ data: { clickType: e.clickType as ClickType, position: fromPosition(e.getPos('clickPos')) } }));
}
