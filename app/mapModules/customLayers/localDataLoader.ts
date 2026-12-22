// The offline data of the data folder as layers: the Local map and terrain items, rebuilt in place when the folder or the settings change.
// The module owns the list of sources and the capabilities; this scans, builds the sources and swaps the items.
import type { MassifLayer, MassifObject, SpecArg } from '@nativescript-community/ui-massifmaps/api';
import { ApplicationSettings } from '@nativescript/core';
import type { ObservableArray } from '@nativescript/core/data/observable-array';
import { debounce } from '@nativescript/core/utils';
import { showError } from '@shared/utils/showError';
import { get, writable } from 'svelte/store';
import type { Provider } from '~/data/tilesources';
import { isEInk } from '~/helpers/theme';
import type { SourceItem } from '~/mapModules/CustomLayersModule';
import {
    type LocalArchive,
    type LocalInventory,
    type SourceInput,
    archiveSpec,
    archivesWithRole,
    enabledLocalData,
    fallbackChain,
    mergedSpec,
    orderedSpec,
    vectorArchives,
    vectorChain
} from '~/mapModules/localData/archives';
import { disabledLocalData, localMapOnlineFallback, localTerrainOnlineFallback, scanLocalData } from '~/mapModules/localData/scan';
import { getMapContext } from '~/mapModules/MapModule';
import { packageService } from '~/services/PackageService';
import { clickHandlerLayerFilter, layerProps, preloading } from '~/stores/mapStore';
import { clickFilterFor } from '~/utils/massif';
import { HILLSHADE_OPTIONS } from './hillshade';
import { getProviderAttribution } from './providers';

const mapContext = getMapContext();

/** What the last scan of the data folder found, enabled or not; null before one ran. */
export const localInventory = writable<LocalInventory>(null);

// item names double as the settings key prefix (`Local_opacity`), so they stay as they were
export const LOCAL_MAP_NAME = 'Local';
export const LOCAL_TERRAIN_NAME = 'Hillshade';

// the style fades the bathymap's `global_landcover` out over z8-9 (`lowzoom_landcover`), tile zoom 8 here
const BATHYMAP_LAST_ZOOM = 8;

/** What the loader needs of the layers module, which owns the sources. */
export interface LocalDataHost {
    customSources: ObservableArray<SourceItem>;
    listenForSourceChanges: boolean;
    hasLocalData: boolean;
    hasRoute: boolean;
    /** the style draws the bathymap's landcover only where the app merges the archive in */
    hasBathymap: boolean;
    baseProviders: { [k: string]: Provider };
    overlayProviders: { [k: string]: Provider };
    applyLowzoomLandcover(): void;
    updateTerrain(): void;
    createHillshadeLayer(id: string, name: string, sourceSpec: any): MassifLayer<'massif::HillshadeRasterTileLayer'>;
    getSourcesLibrary(): Promise<void>;
    createDataSource(id: string, provider: Provider): Promise<{ sourceSpec: any }>;
}

export class LocalDataLoader {
    constructor(private readonly host: LocalDataHost) {}

    /** Stops watching the settings and forgets the objects of the last load: the map they belong to is gone. */
    release() {
        this.localDataUnsubscribers.forEach((unsubscribe) => unsubscribe());
        this.localDataUnsubscribers = [];
        this.localObjects = [];
    }

    /** The SDK objects the current local load built, released once the next one replaced them. */
    private localObjects: MassifObject[] = [];
    private localGeneration = 0;
    private localFolder: string;
    // one load at a time: a toggle while one builds would interleave their items
    private localLoad = Promise.resolve();
    private localDataUnsubscribers: (() => void)[] = [];

    /** Rescans the folder and rebuilds the Local map and terrain items in place. */
    loadLocalData(folder = this.localFolder) {
        this.localLoad = this.localLoad.then(() => this.buildLocalData(folder)).catch(showError);
        return this.localLoad;
    }

    watchLocalDataSettings() {
        const reload = debounce(() => this.loadLocalData(), 300);
        let ready = false;
        this.localDataUnsubscribers = [localMapOnlineFallback, localTerrainOnlineFallback, disabledLocalData].map((store) => store.subscribe(() => ready && reload()));
        ready = true;
    }

    private async buildLocalData(folder: string) {
        if (!folder) {
            return;
        }
        this.localFolder = folder;
        const inventory = scanLocalData(folder);
        localInventory.set(inventory);
        const enabled = enabledLocalData(inventory, get(disabledLocalData));
        const previousObjects = this.localObjects;
        this.localObjects = [];
        this.localGeneration++;
        const local = await this.buildLocalMapItem(enabled);
        const terrainItem = await this.buildLocalTerrainItem(enabled);
        const replacedLayers = [this.setLocalItem(LOCAL_MAP_NAME, local?.item), this.setLocalItem(LOCAL_TERRAIN_NAME, terrainItem)];

        const archives = [...enabled.regions.flatMap((region) => region.archives), ...enabled.world];
        this.host.hasLocalData = !!local;
        this.host.hasBathymap = !!local && archivesWithRole(enabled.world, 'bathymap').length > 0;
        this.host.applyLowzoomLandcover();
        this.host.hasRoute = archives.some((archive) => archive.role === 'routes');
        packageService.setLocalVectorData(local?.layer, archivesWithRole(archives, 'map'));
        // before the replaced layers go: it moves the terrain slots off them
        this.host.updateTerrain();
        replacedLayers.forEach((layer) => layer?.destroy());
        previousObjects.forEach((object) => object.destroy());
    }

    /** Swaps a Local item in place, keeping its rank. Returns the layer it took off, for the caller to release. */
    private setLocalItem(name: string, item: SourceItem | null) {
        const index = this.host.customSources.findIndex((source) => source.local && source.name === name);
        const previous = index === -1 ? null : this.host.customSources.getItem(index);
        // by stack membership: the woven DEM's `layer` is the composite's child, never in the stack
        const previousLayer = previous ? (previous.terrainLayer ?? previous.layer) : null;
        const stacked = !!previousLayer && mapContext.getLayerIndex(previousLayer) !== -1;
        if (item && !item.terrain && stacked) {
            mapContext.replaceLayer(previousLayer, item.layer);
        } else {
            if (stacked) {
                mapContext.removeLayer(previousLayer);
            }
            if (item && !item.terrain) {
                mapContext.addLayer(item.layer, 'map');
            }
        }
        // the list's splice handler would move the layer into the custom layers' range
        const listening = this.host.listenForSourceChanges;
        this.host.listenForSourceChanges = false;
        if (item && previous) {
            this.host.customSources.setItem(index, item);
        } else if (item) {
            this.host.customSources.push(item);
        } else if (previous) {
            this.host.customSources.splice(index, 1);
        }
        this.host.listenForSourceChanges = listening;
        return previousLayer;
    }

    /** `multi` picks the archive per tile from each one's tile mask; a lone region needs none. */
    private localMulti(name: string, sources: SourceInput[]) {
        if (sources.length <= 1) {
            return sources[0];
        }
        const prefix = `source.local.${this.localGeneration}.${name}`;
        const multi = mapContext.getMap().source(`${prefix}.multi`, { type: 'multi' });
        this.localObjects.push(multi);
        sources.forEach((source, index) => multi.call('add', this.localSourceHandle(`${prefix}.${index}`, source), ''));
        return multi.handle;
    }

    private localSourceHandle(id: string, input: SourceInput) {
        if (typeof input === 'number') {
            return input;
        }
        const source = mapContext.getMap().source(id, input);
        this.localObjects.push(source);
        return source.handle;
    }

    private localBathymap(archives: LocalArchive[]) {
        const handles = archives.map((archive, index) => {
            const source = mapContext.getMap().source(`source.local.${this.localGeneration}.bathymap.${index}`, archiveSpec(archive));
            this.localObjects.push(source);
            // merged over whichever source answers: past this it would replace their parent tiles
            source.set('maxOverzoomLevel', Math.max(0, BATHYMAP_LAST_ZOOM - source.get('maxZoom')));
            return source.handle;
        });
        return mergedSpec(handles);
    }

    /** Its own cache file: the same provider added as a layer already has one under its id. */
    private async onlineFallback(providerId: string) {
        await this.host.getSourcesLibrary();
        const provider = this.host.baseProviders[providerId] ?? this.host.overlayProviders[providerId];
        const data = provider && (await this.host.createDataSource(`${providerId}_local_fallback`, provider));
        return data ? { provider, sourceSpec: data.sourceSpec } : null;
    }

    private async buildLocalMapItem({ regions, world }: LocalInventory) {
        const regionSources = regions.map((region) => mergedSpec(vectorArchives(region.archives).map(archiveSpec))).filter(Boolean);
        const worldSource = mergedSpec(vectorArchives(world).map(archiveSpec));
        const bathymap = this.localBathymap(archivesWithRole(world, 'bathymap'));
        if (!regionSources.length && !worldSource && !bathymap) {
            return null;
        }
        const online = get(localMapOnlineFallback) ? await this.onlineFallback('openfreemap') : null;
        const opacity = ApplicationSettings.getNumber(`${LOCAL_MAP_NAME}_opacity`, 1);
        // composite so the DEM can be woven into the style's layer order rather than stacked
        const spec: SpecArg<'layer', 'composite-vector'> = {
            type: 'composite-vector',
            source: vectorChain({ regions: this.localMulti('map', regionSources), online: online?.sourceSpec, world: worldSource, bathymap }),
            style: mapContext.mapDecoder.id,
            layerBlendingSpeed: isEInk ? 0 : 3,
            labelBlendingSpeed: isEInk ? 0 : 3,
            labelRenderOrder: 1, // VECTOR_TILE_RENDER_ORDER_LAST
            opacity,
            preloading: get(preloading),
            clickRadius: layerProps['clickRadius'],
            tileCacheCapacity: (__CATALYST__ ? 256 : 30) * 1024 * 1024,
            clickHandlerLayerFilter: clickFilterFor(get(clickHandlerLayerFilter)),
            tileSubstitutionPolicy: 'TILE_SUBSTITUTION_POLICY_VISIBLE',
            visible: opacity !== 0
        };
        const layer = mapContext.getMap().buildLayer(`layer.local.${this.localGeneration}`, spec);
        layer.onFeatureClick((e) => {
            e.consumed = mapContext.vectorTileClicked(mapContext.featureClickData(e));
        });
        const item: SourceItem = {
            layer,
            spec,
            name: LOCAL_MAP_NAME,
            opacity,
            options: {
                zoomLevelBias: {
                    min: 0,
                    max: 5,
                    step: 0.05,
                    default: 0
                }
            },
            legend: 'https://www.openstreetmap.org/key.html',
            local: true,
            provider: { name: LOCAL_MAP_NAME, attribution: online && getProviderAttribution(online.provider) }
        };
        return { item, layer };
    }

    private async buildLocalTerrainItem({ regions, world }: LocalInventory): Promise<SourceItem> {
        const regionSources = regions.flatMap((region) => archivesWithRole(region.archives, 'terrain').map(archiveSpec));
        const worldSource = orderedSpec(archivesWithRole(world, 'terrain').map(archiveSpec));
        if (!regionSources.length && !worldSource) {
            return null;
        }
        const online = get(localTerrainOnlineFallback) ? await this.onlineFallback('mapterhorn') : null;
        const chain = fallbackChain({ regions: this.localMulti('terrain', regionSources), online: online?.sourceSpec, world: worldSource });
        // the offline tiles carry no encoding of their own and would borrow the online source's terrarium, which flattens
        // their mapbox relief; an archive declaring its own encoding still wins
        const source = online && typeof chain === 'object' ? { ...chain, metaData: { dem_encoding: 'mapbox' } } : chain;
        // no addLayer: updateTerrain stacks it or weaves it into `#hillshade`
        const layer = this.host.createHillshadeLayer(`layer.hillshade.local.${this.localGeneration}`, LOCAL_TERRAIN_NAME, source);
        return {
            name: LOCAL_TERRAIN_NAME,
            opacity: ApplicationSettings.getNumber(`${LOCAL_TERRAIN_NAME}_opacity`, 1),
            layer,
            terrainLayer: layer,
            options: HILLSHADE_OPTIONS,
            local: true,
            terrain: true,
            provider: { name: LOCAL_TERRAIN_NAME, attribution: online && getProviderAttribution(online.provider) }
        };
    }
}
