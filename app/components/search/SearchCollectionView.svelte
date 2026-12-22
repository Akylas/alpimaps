<script lang="ts">
    import { l } from '@nativescript-community/l';
    import { CollectionView } from '@nativescript-community/ui-collectionview';
    import { ApplicationSettings, ObservableArray, Screen } from '@nativescript/core';
    import { createEventDispatcher } from '@shared/utils/svelte/ui';
    import deburr from 'deburr';
    import type { Point as GeoJSONPoint } from 'geojson';
    import { Template } from '@nativescript-community/svelte-native/components';
    import { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { GeoLocation } from '~/handlers/GeoHandler';
    import { osmicon } from '~/helpers/formatter';
    import { getBoundsOfDistance, getDistance, getDistanceSimple, getMetersPerPixel } from '~/helpers/geolib';
    import { onThemeChanged } from '~/helpers/theme';
    import { formatter } from '~/mapModules/ItemFormatter';
    import { type SearchRankMode, searchMatchTier, searchRank } from '~/utils/searchRank';
    import { getMapContext } from '~/mapModules/MapModule';
    import { featureSearchSources } from '~/mapModules/mapFeatures';
    import { photonSearch } from '~/helpers/photonSearch';
    import type { IItem as Item } from '~/models/Item';
    import type { Photon } from '~/photon';
    import { networkService, regionToOSMString } from '~/services/NetworkService';
    import type { GeoResult } from '~/services/PackageService';
    import { packageService } from '~/services/PackageService';
    import { type MapBounds, type MapPos, computeDistanceBetween, fromBounds, fromPosition, geometryBounds } from '~/utils/geo';
    import type { SearchOptions } from '~/services/PackageService';
    import { showSnack } from '~/utils/ui';
    import { arraySortOn } from '~/utils/utils';
    import { colors } from '~/variables';
    import SearchRow from '~/components/search/SearchRow.svelte';
    import { isSameResult } from '~/components/search/searchContent';
    import { rowPosition } from '~/components/ui/classes';
    import { HereFeature, PhotonFeature } from './Features';

    $: ({ colorOnSurface } = $colors);

    const dispatch = createEventDispatcher();
    export let dataItems: ObservableArray<SearchItem> = new ObservableArray();
    // export let filteringOSMKey = false;
    // export let filteredDataItems: SearchItem[] = dataItems;
    export let loading = false;
    let currentQuery;
    export let searchResultsCount = 0;
    /** the kinds of result come first (see searchRank), each kind by distance */
    export let rankMode: SearchRankMode = 'poi';
    export let showItemMenu = true;
    /** the rows draw the card of the list, on the page */
    export let carded = false;
    /** the owner shows the empty state itself */
    export let notifyNoResult = true;
    const mapContext = getMapContext();

    // export function getFilteredDataItems() {
    //     return filteredDataItems;
    // }
    const providerColors = {
        here: 'blue',
        carto: 'orange',
        photon: 'red'
    };
    function cleanUpString(s) {
        return new deburr.Deburr(s)
            .toString()
            .toLowerCase()
            .replace(/["'`]/g, ' ')
            .replace(/^(the|le|la|el)\s/, '')
            .trim();
    }

    interface SearchItem extends Item {
        geometry: GeoJSONPoint;
        distance: number;
        matchTier?: number;
        categoryLabel?: string;
    }

    $: searchResultsCount = dataItems ? dataItems.length : 0;
    // $: updateFilteredDataItems(filteringOSMKey);

    // export function updateFilteredDataItems(filter) {
    //     if (filter) {
    //         filteredDataItems = dataItems.filter((d) => d.properties.osm_key === currentQuery);
    //     } else {
    //         filteredDataItems = dataItems as any;
    //     }
    // }
    function getItemIcon(item: SearchItem) {
        const icons = formatter.geItemIcon(item);
        return osmicon(icons);
    }
    function getItemIconColor(item: SearchItem) {
        return providerColors[item.properties.provider] || colorOnSurface;
    }
    function getItemTitle(item: SearchItem) {
        return formatter.getItemTitle(item);
    }
    function getItemSubtitle(item: SearchItem, title?: string) {
        return formatter.getItemSubtitle(item, title);
    }
    async function prepareItems(r: GeoResult[], callback) {
        if (!loading || r.length === 0) {
            // was cancelled
            return;
        }
        callback(
            r.map((s: SearchItem) => {
                const title = getItemTitle(s);
                const categoryLabel = formatter.getItemCategory(s);
                const { class: itemClass, osm_value: osmValue, subclass } = s.properties;
                const categories = [itemClass, osmValue, subclass, categoryLabel].filter((category) => !!category).map((category) => cleanUpString(String(category).replace(/[_-]/g, ' ')));
                return {
                    ...s,
                    style: { color: getItemIconColor(s), icon: getItemIcon(s) },
                    title,
                    subtitle: getItemSubtitle(s, title),
                    categoryLabel,
                    matchTier: searchMatchTier(cleanUpString(title), currentQuery, categories)
                };
            })
        );
    }

    async function searchInGeocodingService(enabled: boolean, options) {
        if (!enabled) {
            return [];
        }
        let result: any = await packageService.searchInLocalGeocodingService(options);
        result = packageService.convertGeoCodingResults(result, true) as any;
        return arraySortOn(
            result.map((r) => {
                r['distance'] = computeDistanceBetween(options.position, {
                    lat: r.geometry.coordinates[1],
                    lon: r.geometry.coordinates[0]
                });
                return r;
            }),
            'distance'
        ) as GeoResult[];
    }
    async function searchInVectorTiles(enabled: boolean, options: SearchOptions) {
        if (!enabled) {
            return [];
        }
        const result = await packageService.searchInVectorTiles(options);
        if (result) {
            return packageService.convertFeatureCollection(result, options);
        } else {
            return [];
        }
    }

    async function herePlaceSearch(enabled: boolean, options: { query: string; language?: string; location?: MapPos; locationRadius?: number }) {
        if (!enabled) {
            return [];
        }
        const result = await networkService.request({
            url: 'https://places.cit.api.here.com/places/v1/discover/search',
            tag: 'here',
            method: 'GET',
            queryParams: {
                q: options.query,
                app_id: HER_APP_ID,
                app_code: HER_APP_CODE,
                radius: options.locationRadius,
                tf: 'plain',
                show_content: 'wikipedia',
                lang: options.language,
                rankby: 'distance',
                limit: 40,
                at: options.location.lat + ',' + options.location.lon
                // in: options.locationRadius ? options.location.lat + ',' + options.location.lon + ';' + options.locationRadius : undefined
            }
        });
        if (result) {
            return result.results.items.map((f) => {
                const r = new HereFeature(f);
                if (options.location) {
                    r['distance'] = computeDistanceBetween(options.location, {
                        lat: r.geometry.coordinates[1],
                        lon: r.geometry.coordinates[0]
                    });
                }
                return r;
            });
        }
        return [];
    }
    export async function instantSearch(_query, position?: MapPos, item?: Item) {
        try {
            loading = true;
            currentQuery = cleanUpString(_query);
            let bounds: MapBounds;
            if (!position) {
                if (item) {
                    if (item.properties?.zoomBounds) {
                        bounds = item.properties.zoomBounds;
                    } else if (item.properties?.extent) {
                        let extent: [number, number, number, number] = item.properties.extent as [number, number, number, number];
                        if (typeof extent === 'string') {
                            if (extent[0] !== '[') {
                                extent = `[${extent as string}]` as any;
                            }
                            extent = JSON.parse(extent as any);
                        }
                        bounds = { southwest: { lat: extent[1], lon: extent[0] }, northeast: { lat: extent[3], lon: extent[2] } };
                    } else if (item.route) {
                        bounds = geometryBounds(item.geometry);
                    } else {
                        const geometry = item.geometry as GeoJSONPoint;
                        position = { lat: geometry.coordinates[1], lon: geometry.coordinates[0] };
                    }
                    if (bounds && !position) {
                        position = { lat: bounds.southwest.lat + (bounds.northeast.lat - bounds.southwest.lat) / 2, lon: bounds.southwest.lon + (bounds.northeast.lon - bounds.southwest.lon) / 2 };
                    }
                } else {
                    position = fromPosition(mapContext.getMap().camera().position());
                }
            }

            const mpp = getMetersPerPixel(position, mapContext.getMap().camera().zoom());
            const searchRadius = bounds
                ? Math.max(getDistanceSimple(position, { lat: bounds.southwest.lat, lon: position.lon }), getDistanceSimple(position, { lon: bounds.southwest.lon, lat: position.lat })) + 1000
                : Math.min(Math.max(mpp * Screen.mainScreen.widthPixels * 2, mpp * Screen.mainScreen.heightPixels * 2), 50000); //meters;
            DEV_LOG && console.log('instantSearch', currentQuery, !!item, position, bounds, searchRadius);
            const options = {
                query: currentQuery,
                language: packageService.currentLanguage,
                // regexFilter: `.*${currentQuery}.*`,
                // filterExpression: `layer='transportation_name'`,
                filterExpression: `regexp_ilike(name,'.*${currentQuery}.*') OR regexp_ilike(class,'.*${currentQuery}.*')`,
                // filterExpression: `class='bakery'`,
                // `REGEXP_LIKE(name, '${_query}')`
                location: position,
                position,
                locationRadius: searchRadius,
                searchRadius,
                bounds: bounds || getBoundsOfDistance(position, searchRadius) // only for Photon
                // locationRadius: 1000,
            };
            // DEV_LOG && console.log('instantSearch', JSON.stringify(position), mapContext.getMap().getZoom(), mpp, JSON.stringify(options));
            let newDataItems = new ObservableArray<SearchItem>();

            function precedes(first: SearchItem, second: SearchItem) {
                // the name first, then what kind of place, then how close
                const tierDifference = (first.matchTier ?? 2) - (second.matchTier ?? 2);
                if (tierDifference) {
                    return tierDifference < 0;
                }
                const rankDifference = searchRank(first.properties, rankMode) - searchRank(second.properties, rankMode);
                return rankDifference ? rankDifference < 0 : first.distance < second.distance;
            }
            // the station query and the general one both find a station
            const seen = new Set<string>();
            // the sources do not tag a stop the same way: the same name next to it is the same stop
            const kept: SearchItem[] = [];
            function addItems(allItems: SearchItem[]) {
                const items = allItems.filter((candidate) => {
                    const { osm_id: osmId, osm_type: osmType } = candidate.properties;
                    if (osmId !== undefined) {
                        const key = `${osmType}${osmId}`;
                        if (seen.has(key)) {
                            return false;
                        }
                        seen.add(key);
                    }
                    if (kept.some((other) => isSameResult(candidate, other))) {
                        return false;
                    }
                    kept.push(candidate);
                    return true;
                });
                if (newDataItems.length === 0) {
                    dataItems = newDataItems = new ObservableArray(items.slice().sort((first, second) => (precedes(first, second) ? -1 : precedes(second, first) ? 1 : 0)));
                } else {
                    items.forEach((item) => {
                        const index = dataItems.findIndex((i) => precedes(item, i));
                        if (index >= 0) {
                            dataItems.splice(index, 0, item);
                        } else {
                            dataItems.push(item);
                        }
                    });
                    searchResultsCount = dataItems ? dataItems.length : 0;
                    // dataItems = dataItems.concat(items);
                }
                // updateFilteredDataItems(filteringOSMKey);
            }
            if (/^(class|subclass)/.test(currentQuery)) {
                bounds = bounds || fromBounds(mapContext.getMap().camera().bounds());
                DEV_LOG && console.log('bounds', bounds);

                const zoom = /peak|campsite/.test(currentQuery) ? 11 : 14;
                const geometry: GeoJSON.Polygon = {
                    type: 'Polygon',
                    coordinates: [
                        [
                            [bounds.northeast.lon, bounds.northeast.lat],
                            [bounds.northeast.lon, bounds.southwest.lat],
                            [bounds.southwest.lon, bounds.southwest.lat],
                            [bounds.southwest.lon, bounds.northeast.lat],
                            [bounds.northeast.lon, bounds.northeast.lat]
                        ]
                    ]
                };
                const array = currentQuery.split(':');
                await searchInVectorTiles(true, {
                    geometry,
                    bounds,
                    minZoom: zoom,
                    maxZoom: zoom,
                    filterExpression: `regexp_ilike(${array[0]},'.*${array[1]}.*')`
                    // layers: ['poi', 'mountain_peak']
                })
                    .then((r) => prepareItems(r, addItems))
                    .catch((err) => console.error('searchInVectorTiles', err, err.stack));
            } else {
                const searchInTiles = ApplicationSettings.getBoolean('searchInTiles', true);
                const searchInGeocoding = ApplicationSettings.getBoolean('searchInGeocoding', true);
                const searchUsingHere = networkService.connected && ApplicationSettings.getBoolean('searchUsingHere', false);
                const searchUsingPhoton = networkService.connected && ApplicationSettings.getBoolean('searchUsingPhoton', true);
                await Promise.all([
                    searchInGeocodingService(searchInGeocoding, options)
                        .then((r) => prepareItems(r, addItems))
                        .catch((err) => console.error('searchInGeocodingService', err)),
                    searchInVectorTiles(searchInTiles, { ...options, searchRadius: Math.min(options.searchRadius, 50000) })
                        .then((r) => prepareItems(r, addItems))
                        .catch((err) => console.error('searchInVectorTiles', err, err.stack)),
                    herePlaceSearch(searchUsingHere, options)
                        .then((r) => prepareItems(r, addItems))
                        .catch((err) => console.error('herePlaceSearch', err, err.stack)),
                    Promise.resolve(searchUsingPhoton ? photonSearch(options) : [])
                        .then((r) => prepareItems(r, addItems))
                        .catch((err) => console.error('photonSearch', err, err.stack)),
                    // what the features look for on top, for this kind of search
                    ...featureSearchSources(rankMode).map((source) =>
                        source
                            .search(options)
                            .then((r) => prepareItems(r, addItems))
                            .catch((err) => console.error('search source', source.id, err, err.stack))
                    )
                ]);
            }
            if (newDataItems.length === 0) {
                dataItems = newDataItems;
                if (notifyNoResult) {
                    showSnack({ message: l('no_result_found') });
                }
                // } else {
                // await loadView();
            } else {
            }
        } catch (err) {
            throw err;
        } finally {
            loading = false;
            // the results came in one by one: each row now knows its place in the card
            refreshCollectionView();
        }
    }
    export function clearSearch(clearQuery = true) {
        // DEV_LOG && console.log('clearSearch', clearQuery, new Error().stack);
        networkService.clearRequests('photon', 'photon-only', 'here');
        loading = false;
        dataItems = new ObservableArray();
        // filteredDataItems = [];
        if (clearQuery) {
            currentQuery = null;
        }
    }
    let collectionView: NativeViewElementNode<CollectionView>;
    function refreshCollectionView() {
        collectionView?.nativeView.refresh();
    }
    onThemeChanged(refreshCollectionView);
</script>

<collectionview bind:this={collectionView} items={dataItems} {...$$restProps}>
    <Template let:index let:item>
        <SearchRow
            actionIcon={showItemMenu ? 'ph-dots-three-vertical' : null}
            {carded}
            {item}
            position={rowPosition(index, dataItems.length)}
            onAction={(payload) => dispatch('menu', payload)}
            onTap={() => dispatch('tap', item)}
        />
    </Template>
</collectionview>
