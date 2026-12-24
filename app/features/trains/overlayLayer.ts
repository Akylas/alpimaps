import type { MassifLayer, MassifSource, SpecArg } from '@nativescript-community/ui-massifmaps/api';
import { getMapContext } from '~/mapModules/MapModule';
import type { LayerType } from '~/mapModules/layerStack';

type VectorLayer = MassifLayer<'massif::VectorTileLayer'>;
type SourceOptions = Omit<SpecArg<'source', 'geojson'>, 'type'>;
type LayerOptions = Omit<SpecArg<'layer', 'vector'>, 'type' | 'source' | 'style'>;

export interface OverlayLayerOptions {
    /** names the source (`source.<id>`) and the layer (`layer.<id>`) */
    id: string;
    /** the layer of the map style the features are drawn in */
    tileLayer: string;
    /** where the layer goes among the map's layers */
    slot: LayerType;
    source?: SourceOptions;
    /** read at each build */
    layer?: () => LayerOptions;
    onFeatureClick?: Parameters<VectorLayer['onFeatureClick']>[0];
}

/** A geojson source and a vector layer on the main map, built with the first features and gone with `clear`. */
export function createOverlayLayer({ id, layer: layerOptions, onFeatureClick, slot, source: sourceOptions, tileLayer }: OverlayLayerOptions) {
    let dataSource: MassifSource<'massif::GeoJSONVectorTileDataSource'> = null;
    let layer: VectorLayer = null;
    let tileLayerIndex: number;

    function buildLayer() {
        const mapContext = getMapContext();
        const built = mapContext.getMap().buildLayer(`layer.${id}`, { type: 'vector', source: dataSource.id, style: mapContext.innerDecoder.id, ...layerOptions?.() });
        if (onFeatureClick) {
            built.onFeatureClick(onFeatureClick);
        }
        return built;
    }

    return {
        get layer() {
            return layer;
        },
        /** Does nothing when the layer is there. */
        build() {
            if (layer) {
                return;
            }
            const mapContext = getMapContext();
            dataSource = mapContext.getMap().source(`source.${id}`, { type: 'geojson', ...sourceOptions });
            tileLayerIndex = dataSource.createLayer(tileLayer);
            layer = buildLayer();
            mapContext.addLayer(layer, slot);
        },
        setFeatures(features: GeoJSON.Feature[]) {
            this.build();
            dataSource.setGeoJSON(tileLayerIndex, { type: 'FeatureCollection', features });
        },
        /** A new decoder has other style parameters: the layer is made again over the same source. */
        rebuildLayer() {
            if (!layer) {
                return;
            }
            const previous = layer;
            layer = buildLayer();
            getMapContext().replaceLayer(previous, layer);
            previous.destroy();
        },
        clear() {
            if (layer) {
                getMapContext().removeLayer(layer, slot);
                layer.destroy();
                layer = null;
            }
            if (dataSource) {
                dataSource.deleteLayer(tileLayerIndex);
                dataSource = null;
            }
        },
        /** The map is gone with what it held: only the references go. */
        forget() {
            layer = null;
            dataSource = null;
        }
    };
}
