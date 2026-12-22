// The terrain the layers module wires into the base map: the DEM that holds the style's `#hillshade` slot, the contours traced from it, and what
// follows the user's settings (slopes, light, paint). The module owns the sources and their list; this owns the slots and the layers they build.
import * as api from '@nativescript-community/ui-massifmaps/api';
import type { MassifLayer, MassifObject, MassifSource } from '@nativescript-community/ui-massifmaps/api';
import { showError } from '@shared/utils/showError';
import type { ObservableArray } from '@nativescript/core/data/observable-array';
import { get } from 'svelte/store';
import type { SourceItem } from '~/mapModules/CustomLayersModule';
import { getMapContext } from '~/mapModules/MapModule';
import { getMapModule } from '~/mapModules/registry';
import { packageService } from '~/services/PackageService';
import { type NutiParamKey, layerProps, nutiProps } from '~/stores/mapStore';
import { terrainMaxZoom } from '~/stores/terrainStore';
import { HILLSHADE_OPTIONS, applyHillshadeSettings, getSlopeHillshadeShader, hillshadeStyleParameters } from './hillshade';

const mapContext = getMapContext();

// slot names are LAYER NAMES in the style (`#hillshade`, `#contour`): an undeclared one is never drawn.
// The number is `massif::CompositeSourceType`, passed as an int (the facade has no enum argument kind).
const HILLSHADE_SLOT = 'hillshade';
export const CONTOUR_SLOT = 'contour';
const COMPOSITE_SOURCE_TYPE_HILLSHADE = 1;
// ContourTileDataSource leaves `maxOverzoomLevel` unset, so without this contours stop at the DEM's
// max zoom (16 online, lower for a local .etiles)
const CONTOUR_MAX_OVERZOOM = 8;

export class TerrainSlots {
    constructor(private readonly host: { customSources: ObservableArray<SourceItem>; hasTerrain: boolean }) {}

    // Built for every DEM, even the woven one kept off the map: ElevationManager is reached through a
    // hillshade layer, so it answers elevation queries while on no map. The elevation decoder comes
    // from the source's `metaData.dem_encoding`.
    createHillshadeLayer(id: string, name: string, sourceSpec: any) {
        const layer = mapContext.getMap().buildLayer(id, { type: 'hillshade', source: sourceSpec });
        this.applyHillshadeSettings(layer, name);
        return layer;
    }
    // read from the store: the proxy answers null for a value at its default.
    // Held so the mode survives a re-attach, where the composite builds a new child
    private slopeMode = !!get(layerProps.getStore('showSlopePercentages'));
    toggleHillshadeSlope(value: boolean) {
        this.slopeMode = value;
        this.applySlopeMode(this.terrainAttachedTo);
        this.applyHillshadeStyleParameters();
    }
    // Takes the composite: a second map has its own child. An EMPTY shader restores the built-in one.
    // Slopes need a TRUE-scale normal map (heightScale 1, no exaggeration): the shader reads the slope
    // angle in degrees off the normal, and a damped heightScale would flatten every slope.
    private applySlopeMode(composite: MassifObject<'massif::CompositeVectorTileLayer'>) {
        this.withExternalChild(composite, HILLSHADE_SLOT, (result) => {
            const child = api.wrap(result.handle, 'massif::HillshadeRasterTileLayer');
            // guarded: both rebuild every normal map (`updateTiles`) and this runs on every attach
            if (child.get('exagerateHeightScaleEnabled') !== !this.slopeMode) {
                child.apply({
                    exagerateHeightScaleEnabled: !this.slopeMode,
                    normalMapLightingShader: this.slopeMode ? getSlopeHillshadeShader() : ''
                });
            }
        });
    }
    // Toggles visibility without touching the source list, which would reload the whole base map.
    // A hidden child fetches nothing, so hidden contours are never traced.
    setSlotVisible(slot: string, visible: boolean) {
        this.withExternalChild(this.terrainAttachedTo, slot, (child) => child.set('visible', visible));
    }

    // The child is what is DRAWN, so the menu and options sheet must write to it. It is rebuilt on
    // every attach, so the item's layer is re-pointed here and persisted settings reapplied.
    private hillshadeChildResult: MassifObject<'massif::Layer'>;
    private setHillshadeChild(composite: MassifObject<'massif::CompositeVectorTileLayer'>) {
        // the previous child is gone with the composite that owned it
        this.hillshadeChildResult?.destroy();
        this.hillshadeChildResult = null;
        const item = this.slotItem;
        if (!composite?.valid || !item) {
            return;
        }
        try {
            this.hillshadeChildResult = composite.call('getExternalChildLayer', HILLSHADE_SLOT);
        } catch (error) {
            DEV_LOG && console.log('setHillshadeChild', error);
            return;
        }
        // a LAYER over the same handle for MassifLayer's `opacity()`/`visible()`; the result stays
        // alive, destroying it would unregister the handle
        const child = api.wrapLayer(this.hillshadeChildResult.handle, 'massif::HillshadeRasterTileLayer');
        this.applyHillshadeSettings(child, item.name, true);
        this.applyHillshadeStyleParameters();
        item.layer = child;
        item.options = HILLSHADE_OPTIONS;
        const index = this.host.customSources.indexOf(item);
        if (index !== -1) {
            this.host.customSources.setItem(index, item);
        }
    }

    // Only what differs is set: a set re-reads the style. A style without a parameter has none to set.
    setStyleParameters(parameters: Record<string, string>) {
        const decoder = mapContext.mapDecoder;
        if (!decoder) {
            return;
        }
        const changed: Record<string, string> = {};
        for (const [parameter, value] of Object.entries(parameters)) {
            try {
                const current = String(decoder.call('getStyleParameter', parameter));
                if (current !== value && Number(current) !== Number(value)) {
                    changed[parameter] = value;
                }
            } catch (error) {
                // not a parameter of this style
            }
        }
        if (Object.keys(changed).length > 0) {
            decoder.call('setStyleParameters', changed);
        }
    }
    applyHillshadeStyleParameters() {
        if (this.slotItem) {
            this.setStyleParameters(hillshadeStyleParameters(this.slotItem.name, this.slopeMode));
        }
    }
    isWoven(item: SourceItem) {
        return item === this.slotItem && item.layer !== item.terrainLayer;
    }
    /**
     * The terrain paint shades from the mesh's own elevation grids, so a capped terrain detail would cap the hillshade
     * with it. With a cap, the layer keeps its own DEM tiles, which refine past the mesh.
     */
    applyTerrainPaint() {
        const paint = get(terrainMaxZoom) === 0;
        packageService.hillshadeLayer?.set('terrainPaintEnabled', paint);
        this.withExternalChild(this.terrainAttachedTo, HILLSHADE_SLOT, (child) => api.wrap(child.handle, 'massif::HillshadeRasterTileLayer').set('terrainPaintEnabled', paint));
    }

    private applyHillshadeSettings(layer: MassifLayer<'massif::HillshadeRasterTileLayer'>, name: string, woven = false) {
        applyHillshadeSettings(layer, name, get(terrainMaxZoom) === 0, woven);
    }
    // a call RESULT is owned by the caller: released so handles do not accumulate per toggle
    private withExternalChild(composite: MassifObject<'massif::CompositeVectorTileLayer'>, slot: string, work: (child: MassifObject<'massif::Layer'>) => void) {
        if (!composite?.valid) {
            return;
        }
        let result: MassifObject<'massif::Layer'>;
        try {
            result = composite.call('getExternalChildLayer', slot);
        } catch (error) {
            // nothing in that slot - not an error, there may be no terrain loaded
            DEV_LOG && console.log('withExternalChild', slot, error);
            return;
        }
        try {
            work(result);
        } finally {
            result.destroy();
        }
    }
    hillshadeLayer: MassifLayer<'massif::HillshadeRasterTileLayer'>;
    /** The DEM, once one is loaded. Feeds the `#hillshade` slot and the generated contours. */
    private terrainSource: MassifSource;
    /** `terrainSource` traced into contour lines, built on first use because it is not always wanted. */
    private contourSource: MassifSource;
    /** The composite the slots are currently wired to, so they can be moved or taken off again. */
    private terrainAttachedTo: MassifObject<'massif::CompositeVectorTileLayer'>;

    /** The DEM item currently holding the slot, so a reorder can tell whether it changed. */
    private slotItem: SourceItem;

    // The style has ONE `#hillshade` slot: one DEM is woven in, every other is a stacked hillshade layer.
    updateTerrain() {
        // a PLAIN array: ObservableArray.filter returns an ObservableArray, which has no index access
        const terrainItems: SourceItem[] = [];
        this.host.customSources.forEach((item) => {
            if (item.terrain && item.terrainLayer) {
                terrainItems.push(item);
            }
        });
        // an OFFLINE DEM always wins (no network needed), else the top-most; `customSources` runs
        // bottom-to-top, so that is the last
        const slotItem = terrainItems.find((item) => item.local) ?? terrainItems[terrainItems.length - 1];
        this.host.hasTerrain = terrainItems.length > 0;

        // same DEM for elevation: a profile over an online source is thousands of tile fetches
        this.hillshadeLayer = packageService.hillshadeLayer = slotItem?.terrainLayer;

        // keyed on the ITEM: `layer.source()` registers a NEW handle per call, and rebuilding the
        // slots every time discards contours before they finish tracing
        if (slotItem !== this.slotItem) {
            this.terrainSource?.destroy();
            this.terrainSource = slotItem ? slotItem.terrainLayer.source() : null;
            // rebuilt: the id is registered against its spec, the same id with a new source is refused
            this.contourSource?.destroy();
            this.contourSource = null;
        }

        // the woven DEM's own layer comes OFF the map: the composite draws its child, both would shade twice
        terrainItems.forEach((item) => {
            const stacked = item !== slotItem;
            const inStack = mapContext.getLayerIndex(item.terrainLayer) !== -1;
            if (stacked && !inStack) {
                mapContext.addLayer(item.terrainLayer, 'customLayers');
            } else if (!stacked && inStack) {
                mapContext.removeLayer(item.terrainLayer, 'customLayers');
            }
            // what the menu and the sheet act on: this layer, until setHillshadeChild re-points the
            // woven one at the child the composite builds
            item.layer = item.terrainLayer;
        });
        this.slotItem = slotItem;
        DEV_LOG &&
            console.log(
                'updateTerrain',
                JSON.stringify({
                    terrainItems: terrainItems.map((item) => ({
                        name: item.name,
                        local: !!item.local,
                        layerValid: !!item.terrainLayer?.valid,
                        stacked: mapContext.getLayerIndex(item.terrainLayer) !== -1
                    })),
                    slot: slotItem?.name,
                    sourceValid: !!this.terrainSource?.valid
                })
            );
        this.updateTerrainAttachment();
        // the 3D mesh reads the same DEM; terrain3d may not be registered
        getMapModule('terrain3d')?.onTerrainSourceChanged();
    }

    // only the TOP-MOST composite: each attachment builds its own child layer over the DEM
    updateTerrainAttachment() {
        const composites = mapContext
            .getLayers()
            .map((added) => added.layer)
            .filter((layer) => layer?.is('massif::CompositeVectorTileLayer'));
        // getLayers is bottom-to-top, so the last one is the one drawn over the others. A hidden one
        // would hide the hillshade with it: the top-most SHOWN one, unless none is
        const shown = composites.filter((layer) => layer.visible() && layer.opacity() > 0);
        const target = this.terrainSource ? (shown[shown.length - 1] ?? composites[composites.length - 1]) : null;
        // adding/removing an external source reloads the composite's tiles: only when target or DEM changed
        if (target?.handle === this.terrainAttachedTo?.handle && this.terrainSource === this.attachedSource) {
            // still re-point the item's layer at the child: updateTerrain reset it to the detached
            // elevation layer, which nothing draws
            this.setHillshadeChild(this.terrainAttachedTo);
            return;
        }
        if (this.terrainAttachedTo) {
            this.detachTerrain(this.terrainAttachedTo);
            this.terrainAttachedTo = null;
        }
        this.attachedSource = target ? this.terrainSource : null;
        if (target) {
            this.terrainAttachedTo = this.attachTerrain(target, true);
        }
    }
    // compared by IDENTITY: `layer.source()` registers a new handle every call
    private attachedSource: MassifSource;

    // not `nutiProps[key]`: the proxy answers null for a value at its default
    private mapOption(key: NutiParamKey): boolean {
        return !!get(nutiProps.getStore(key));
    }

    // Public: a cloned composite on a second map needs its own slots. The contour source wraps the DEM
    // (traced, shared across maps). Both slots always attach; toggled-off ones are hidden, not detached.
    // `owner`: the main map's own composite, whose hillshade child the layer menu and its options drive. A second
    // map's only gets the same settings: taking that role would leave the main map's hillshade to the clone's child
    attachTerrain(layer: MassifLayer, owner = false): MassifObject<'massif::CompositeVectorTileLayer'> | null {
        if (!this.terrainSource || !layer?.is('massif::CompositeVectorTileLayer')) {
            return null;
        }
        // `is` is not a type guard, so re-type via `wrap`, which registers nothing to release
        const composite = api.wrap(layer.handle, 'massif::CompositeVectorTileLayer');
        try {
            if (!this.contourSource) {
                this.contourSource = mapContext.getMap().source('source.contour', {
                    type: 'contour',
                    source: this.terrainSource.handle,
                    maxOverzoomLevel: CONTOUR_MAX_OVERZOOM
                });
            }
            composite.call('addExternalDataSource', HILLSHADE_SLOT, this.terrainSource.handle, COMPOSITE_SOURCE_TYPE_HILLSHADE);
            composite.call('addVectorDataSource', CONTOUR_SLOT, this.contourSource.handle);
        } catch (error) {
            showError(error);
            return null;
        }
        // the children are brand new: reapply the user's choices
        if (owner) {
            this.setHillshadeChild(composite);
        } else if (this.slotItem) {
            const name = this.slotItem.name;
            this.withExternalChild(composite, HILLSHADE_SLOT, (result) => this.applyHillshadeSettings(api.wrapLayer(result.handle, 'massif::HillshadeRasterTileLayer'), name, true));
        }
        this.withExternalChild(composite, CONTOUR_SLOT, (child) => child.set('visible', this.mapOption('contours')));
        this.applySlopeMode(composite);
        DEV_LOG && this.logSlotStatus(composite);
        return composite;
    }

    // tells "not attached" from "attached but the style has no such layer" (SDK only warns about it)
    private logSlotStatus(composite: MassifObject<'massif::CompositeVectorTileLayer'>) {
        try {
            const declared = mapContext.mapDecoder?.get('styleLayerNames') ?? [];
            const registered = (composite.call('getExternalDataSourceNames') ?? []) as string[];
            console.log(
                'attachTerrain slots',
                JSON.stringify({
                    slots: registered.map((name) => `${name}: ${declared.includes(name) ? 'OK' : 'MISSING in style'}`),
                    contours: this.mapOption('contours')
                })
            );
        } catch (error) {
            console.log('logSlotStatus', error);
        }
    }

    /** A name the composite never held is simply false, not an error. */
    private detachTerrain(composite: MassifObject<'massif::CompositeVectorTileLayer'>) {
        // the child goes with the slot; the next attach re-points the item
        this.hillshadeChildResult?.destroy();
        this.hillshadeChildResult = null;
        if (!composite?.valid) {
            return;
        }
        try {
            composite.call('removeExternalDataSource', HILLSHADE_SLOT);
            composite.call('removeExternalDataSource', CONTOUR_SLOT);
        } catch (error) {
            DEV_LOG && console.log('detachTerrain', error);
        }
    }
}
