// The map's layer the route being planned is drawn on: its waypoints, the lines between them and the routes computed. The panel decides what
// is drawn and what a click does; this owns the native source and layer, built the first time something is drawn.
import type { MassifEventData, MassifLayer, MassifSource } from '@nativescript-community/ui-massifmaps/api';
import { ApplicationSettings } from '@nativescript/core';
import type { Feature } from 'geojson';
import type { MapContext } from '~/mapModules/MapModule';

/** While a point of the route is dragged, the route steps back behind the preview that replaces a part of it */
const DRAG_DIMMED_OPACITY = 0.3;

export interface DirectionsRouteLayerHooks {
    onFeatureClick: (event: MassifEventData<'massif::VectorTileLayer', 'vectortile.clicked'>) => void;
    /** the layer was built and added to the map */
    onLayerBuilt: () => void;
}

export class DirectionsRouteLayer {
    private dataSource: MassifSource<'massif::GeoJSONVectorTileDataSource'>;
    private layer: MassifLayer<'massif::VectorTileLayer'>;

    constructor(
        private readonly mapContext: MapContext,
        private readonly hooks: DirectionsRouteLayerHooks,
        /** names the source and the map layer: another panel that draws routes (the loops) has its own. The vector layer of the style stays `directions`. */
        private readonly name = 'directions'
    ) {}

    private getDataSource() {
        if (!this.dataSource) {
            this.dataSource = this.mapContext.getMap().source(`source.${this.name}`, { type: 'geojson', defaultLayerBuffer: 0, simplifyTolerance: 2, minZoom: 0, maxZoom: 24 });
            this.dataSource.createLayer('directions');
        }
        return this.dataSource;
    }

    private ensureLayer() {
        if (!this.layer) {
            const { mapContext } = this;
            this.layer = mapContext.getMap().buildLayer(`layer.${this.name}.${mapContext.innerDecoder.handle}`, {
                type: 'vector',
                source: this.getDataSource().id,
                style: mapContext.innerDecoder.id,
                labelRenderOrder: 'VECTOR_TILE_RENDER_ORDER_LAST',
                clickRadius: ApplicationSettings.getNumber('route_click_radius', 16),
                layerBlendingSpeed: 0,
                labelBlendingSpeed: 0
            });
            this.layer.onFeatureClick(this.hooks.onFeatureClick);
            mapContext.addLayer(this.layer, 'directions');
            this.hooks.onLayerBuilt();
        }
    }

    /** Draws the features: the first time, the layer is built. `getFeatures` is read when the draw happens, not when it is asked for. */
    setGeoJSON(getFeatures: () => Feature[]) {
        this.ensureLayer();
        // TODO: fix the timeout should not be needed, but without the first setLayerGeoJSONString wont show anything
        setTimeout(() => {
            this.dataSource.setGeoJSON(1, {
                type: 'FeatureCollection',
                features: getFeatures()
            });
        }, 0);
    }

    /** Empties what is drawn. False when nothing was ever drawn. */
    clear() {
        if (!this.dataSource) {
            return false;
        }
        this.dataSource.deleteLayer(1);
        this.dataSource.createLayer('directions');
        return true;
    }

    setDimmed(dimmed: boolean) {
        this.layer?.opacity(dimmed ? DRAG_DIMMED_OPACITY : 1);
    }

    destroy() {
        this.dataSource = null;
        this.layer = null;
    }
}
