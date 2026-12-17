<script lang="ts">
    // The full-screen search of the design (UX rule 6): the round search button of the map opens it. A header with the back button and the field,
    // the filters, then the recent searches, the results or a word on why there are none. The main menu button sits beside the search button.
    import { HorizontalPosition, VerticalPosition } from '@nativescript-community/ui-popover';
    import { showPopover } from '@nativescript-community/ui-popover/svelte';
    import { ApplicationSettings, GridLayout, ObservableArray, TextField } from '@nativescript/core';
    import { showError } from '@shared/utils/showError';
    import type { Point } from 'geojson';
    import { tick } from 'svelte';
    import { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { lc, slc } from '~/helpers/locale';
    import { getMapContext } from '~/mapModules/MapModule';
    import { type ItemMenuAction, getItemMenuPage } from '~/mapModules/itemActions';
    import type { IItem as Item } from '~/models/Item';
    import { packageService } from '~/services/PackageService';
    import { rememberSearchItem, searchHistory } from '~/stores/historyStore';
    import { showActionMenu } from '~/utils/ui/index.common';
    import { fonts, windowInset } from '~/variables';
    import Button from '~/components/ui/Button.svelte';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import Surface from '~/components/ui/Surface.svelte';
    import SearchCollectionView from '~/components/search/SearchCollectionView.svelte';
    import SearchHistoryList from '~/components/search/SearchHistoryList.svelte';
    import { MIN_QUERY_LENGTH, searchContent } from '~/components/search/searchContent';

    interface SearchItem extends Item {
        geometry: Point;
        distance: number;
    }

    let buttons: NativeViewElementNode<GridLayout>;
    let textField: NativeViewElementNode<TextField>;
    let collectionView: SearchCollectionView;
    let searchAsTypeTimer;
    let loading = false;
    let searchAroundItem = false;
    export let dataItems: ObservableArray<SearchItem> = null;
    export let item: Item;
    let currentSearchText: string = null;
    const mapContext = getMapContext();

    /** the buttons at rest, which the item sheet fades with the other map buttons */
    export function getNativeView() {
        return buttons && buttons.nativeView;
    }

    let open = false;
    // the body is built the first time the search opens
    let loaded = false;
    $: if (open) {
        loaded = true;
    }
    let searchResultsCount = 0;
    let didSearch = false;
    $: content = searchContent({ query: currentSearchText ?? '', resultCount: searchResultsCount ?? 0, loading, didSearch, historyCount: $searchHistory.length });

    export function hasFocus() {
        return open;
    }

    async function openSearch() {
        open = true;
        await tick();
        textField.nativeView.focus();
        if (currentSearchText?.length >= MIN_QUERY_LENGTH && !searchResultsCount) {
            instantSearch(currentSearchText);
        }
    }

    export async function searchForQuery(query) {
        open = true;
        await tick();
        clearSearch();
        currentSearchText = query;
        textField.nativeView.text = query;
        instantSearch(query);
    }

    function onReturnKey() {
        if (searchAsTypeTimer) {
            clearTimeout(searchAsTypeTimer);
            searchAsTypeTimer = null;
        }
        instantSearch(currentSearchText);
    }

    function reloadSearch() {
        if (currentSearchText && !loading && !searchAsTypeTimer) {
            instantSearch(currentSearchText);
        }
    }

    function onTextChanged(text: string) {
        const query = text.toLowerCase();
        if (query !== currentSearchText) {
            if (query) {
                if (searchAsTypeTimer) {
                    clearTimeout(searchAsTypeTimer);
                    searchAsTypeTimer = null;
                }
                if (query.length >= MIN_QUERY_LENGTH) {
                    didSearch = false;
                    searchAsTypeTimer = setTimeout(() => {
                        searchAsTypeTimer = null;
                        instantSearch(query);
                    }, 1000);
                } else {
                    // the timeout is to allow svelte to see changes with $:
                    setTimeout(() => {
                        clearSearch(false);
                    }, 0);
                }
            }
            currentSearchText = query;
        }
    }

    async function ensureLoaded() {
        if (!loaded) {
            loaded = true;
            await tick();
        }
    }
    async function instantSearch(_query) {
        try {
            if (/\d+(\.\d+)?\s*,\s*\d+(\.\d+)?/.test(_query)) {
                const latlong = _query.split(':')[1].split(',').map(parseFloat) as [number, number];
                if (latlong[0] !== 0 || latlong[1] !== 0) {
                    getMapContext().selectItem({
                        item: {
                            properties: {},
                            geometry: {
                                coordinates: latlong
                            } as any
                        },
                        isFeatureInteresting: true
                    });
                }
                return;
            }
            loading = true;
            await ensureLoaded();
            await collectionView?.instantSearch(_query, undefined, searchAroundItem ? item : undefined);
            didSearch = true;
        } catch (err) {
            showError(err);
        } finally {
            loading = false;
        }
    }
    export function clearSearch(clearQuery = true) {
        didSearch = false;
        loading = false;
        if (collectionView) {
            collectionView.clearSearch(clearQuery);
        }
        if (searchAsTypeTimer) {
            clearTimeout(searchAsTypeTimer);
            searchAsTypeTimer = null;
        }
        if (clearQuery) {
            currentSearchText = null;
            if (textField) {
                textField.nativeView.text = '';
            }
            showingOnMap = false;
        }
        mapContext.showMapResultsPager(null);
    }
    /** closes the search: the field keeps its text, its results stay for the next time */
    export function unfocus() {
        if (searchAsTypeTimer) {
            clearTimeout(searchAsTypeTimer);
            searchAsTypeTimer = null;
        }
        open = false;
        textField?.nativeView.clearFocus();
    }

    function showMapMenu(event) {
        mapContext.showMapMenu(event);
    }
    function showMapOptions(event) {
        mapContext.showMapOptions(event);
    }
    // the shared dispatcher hands the payload over as is, not as an event with a `detail`
    async function onItemMenu(payload, extraActions: ItemMenuAction[] = []) {
        const { event, item } = payload;
        try {
            const action = await showActionMenu(getItemMenuPage(item, extraActions), { anchor: event.object, vertPos: VerticalPosition.BELOW, horizPos: HorizontalPosition.ALIGN_RIGHT });
            if (action) {
                if (!extraActions.some((extra) => extra.id === action.id)) {
                    rememberSearchItem(item);
                }
                if (action.leavesSearch) {
                    unfocus();
                }
                await action.run?.();
            }
        } catch (error) {
            showError(error);
        }
    }
    function selectSearchItem(item) {
        rememberSearchItem(item);
        mapContext.selectItem({ item, isFeatureInteresting: true, minZoom: 17, preventZoom: false });
        unfocus();
    }
    function onHistoryItemMenu(payload) {
        onItemMenu(payload, [{ id: 'remove_from_history', icon: 'mdi-history', name: lc('remove_from_history'), run: () => searchHistory.remove(payload.item) }]);
    }

    $: if (showingOnMap && dataItems) {
        showResultsOnMap(dataItems, false);
    }
    function toggleShowResultsOnMap() {
        if (showingOnMap) {
            showingOnMap = false;
            mapContext.showMapResultsPager(null);
        } else {
            showResultsOnMap(dataItems);
        }
    }
    let showingOnMap = false;
    function showResultsOnMap(items: ObservableArray<SearchItem>, shouldUnfocus = true) {
        try {
            if (!items || items.length === 0) {
                mapContext.showMapResultsPager(null);
                showingOnMap = false;
            } else {
                showingOnMap = true;
                // the pager draws the pins and frames them
                mapContext.showMapResultsPager(items['_array'].slice(), currentSearchText);
            }
            if (shouldUnfocus) {
                unfocus();
            }
        } catch (error) {
            showError(error);
        }
    }

    // which places are searched: a switch changes the results, so the search runs again once the menu is closed
    async function showSearchOptions(event) {
        try {
            let changed = false;
            const sources: { id: string; title: string; icon: string; value: boolean }[] = [];
            const addSource = (id: string, title: string, icon: string, fallback: boolean) => sources.push({ id, title: lc(title), icon, value: ApplicationSettings.getBoolean(id, fallback) });
            if (packageService.localOSMOfflineGeocodingService) {
                addSource('searchInGeocoding', 'search_using_geocoding', 'ph-database', true);
            }
            if (packageService.localVectorTileLayer) {
                addSource('searchInTiles', 'search_in_vectortiles', 'ph-map-trifold', true);
            }
            addSource('searchUsingHere', 'search_using_here', 'ph-cloud', false);
            addSource('searchUsingPhoton', 'search_using_photon', 'ph-globe', true);
            const SwitchMenu = (await import('~/components/ui/SwitchMenu.svelte')).default;
            await showPopover({
                view: SwitchMenu,
                anchor: event.object,
                vertPos: VerticalPosition.BELOW,
                horizPos: HorizontalPosition.ALIGN_LEFT,
                props: {
                    title: lc('search_sources'),
                    icon: 'ph-sliders-horizontal',
                    switches: sources,
                    onToggle(id: string, value: boolean) {
                        changed = true;
                        ApplicationSettings.setBoolean(id, value);
                    }
                }
            });
            if (changed) {
                reloadSearch();
            }
        } catch (error) {
            showError(error);
        }
    }
</script>

<!-- the full-screen search: a backdrop that reaches under the system bars, then the content inside them -->
<gridlayout class="search-screen" ios:iosOverflowSafeArea={true} visibility={open && $$restProps.visibility !== 'collapse' ? 'visible' : 'collapse'} on:tap={() => {}} style="z-index:2000;" />
<gridlayout
    class="search-content"
    rows="auto,auto,*"
    style="z-index:2001;"
    visibility={open && $$restProps.visibility !== 'collapse' ? 'visible' : 'collapse'}
    android:paddingBottom={Math.max($windowInset.bottom, $windowInset.keyboard)}
    android:paddingLeft={$windowInset.left}
    android:paddingRight={$windowInset.right}
    android:paddingTop={$windowInset.top}
>
    <gridlayout columns="auto,*" padding="8 12 8 8">
        <RoundButton icon="ph-arrow-left" size={__ANDROID__ ? 'large' : 'normal'} verticalAlignment="center" onTap={unfocus} />
        <Surface class="search-field" col={1} columns="auto,*,auto,auto" kind="floating" margin="0 0 0 4" shape="capsule" verticalAlignment="center">
            <label class="search-field-icon" fontFamily={$fonts.ph} text="ph-magnifying-glass" />
            <textfield
                bind:this={textField}
                class="search-field-text"
                autocapitalizationType="none"
                col={1}
                floating={false}
                hint={$slc('search')}
                placeholder={$slc('search')}
                returnKeyType="search"
                variant="none"
                verticalTextAlignment="center"
                on:returnPress={onReturnKey}
                on:textChange={(event) => onTextChanged(event['value'])}
            />
            <activityindicator busy={true} col={2} height={20} margin="0 8" visibility={loading ? 'visible' : 'collapse'} width={20} />
            <label
                class="search-field-icon"
                col={3}
                fontFamily={$fonts.ph}
                text="ph-x"
                visibility={currentSearchText && currentSearchText.length > 0 && !loading ? 'visible' : 'collapse'}
                on:tap={() => clearSearch()}
            />
        </Surface>
    </gridlayout>

    <!-- the filters: what the search looks around, and which places it asks -->
    <stacklayout class="search-filters" orientation="horizontal" row={1}>
        <Button
            check={searchAroundItem}
            icon="ph-map-pin"
            kind={searchAroundItem ? 'tonal' : 'outline'}
            label={lc('search_around_item')}
            marginRight={8}
            selected={searchAroundItem}
            size="small"
            visibility={item ? 'visible' : 'collapse'}
            onTap={() => (searchAroundItem = !searchAroundItem)}
        />
        <Button icon="ph-sliders-horizontal" kind="outline" label={lc('search_sources')} size="small" onTap={showSearchOptions} />
    </stacklayout>

    {#if loaded}
        <gridlayout row={2} rows="auto,*">
            <label class="ui-section-label" text={lc('results_count', searchResultsCount)} visibility={content === 'results' ? 'visible' : 'collapse'} />
            <SearchCollectionView
                bind:this={collectionView}
                bind:searchResultsCount
                bind:dataItems
                carded={true}
                notifyNoResult={false}
                paddingBottom={80}
                row={1}
                visibility={content === 'results' ? 'visible' : 'collapse'}
                on:tap={(event) => selectSearchItem(event)}
                on:menu={onItemMenu}
            />
            <scrollview rowSpan={2} visibility={content === 'recent' ? 'visible' : 'collapse'}>
                <SearchHistoryList items={$searchHistory} on:clear={() => searchHistory.clear()} on:menu={onHistoryItemMenu} on:tap={(event) => selectSearchItem(event)} />
            </scrollview>
            <stacklayout class="search-empty" rowSpan={2} visibility={content === 'hint' || content === 'noResult' ? 'visible' : 'collapse'}>
                <label class="search-empty-icon" fontFamily={$fonts.ph} text={content === 'noResult' ? 'ph-map-pin-line' : 'ph-magnifying-glass'} />
                <label class="search-empty-title" text={content === 'noResult' ? lc('no_result_found') : lc('search_hint_title')} />
                <label class="search-empty-text" text={content === 'noResult' ? lc('search_no_result_desc') : lc('search_hint_desc')} />
            </stacklayout>
            <Button
                horizontalAlignment="center"
                icon="ph-map-trifold"
                kind={showingOnMap ? 'tonal' : 'filled'}
                label={lc('show_on_map')}
                margin="0 0 16 0"
                rowSpan={2}
                selected={showingOnMap}
                verticalAlignment="bottom"
                visibility={content === 'results' ? 'visible' : 'collapse'}
                onTap={toggleShowResultsOnMap}
            />
        </gridlayout>
    {/if}
</gridlayout>

<!-- at rest: the search and the main menu, two round buttons with nothing between them (the map stays touchable there) -->
<gridlayout bind:this={buttons} {...$$restProps} columns="auto,*,auto" isPassThroughParentEnabled={true} visibility={open ? 'collapse' : ($$restProps.visibility ?? 'visible')}>
    <RoundButton floating={true} icon="ph-magnifying-glass" onTap={openSearch} size={__ANDROID__ ? 'large' : 'normal'} />
    <RoundButton col={2} floating={true} icon="ph-dots-three-vertical" onLongPress={showMapOptions} onTap={showMapMenu} size={__ANDROID__ ? 'large' : 'normal'} />
</gridlayout>
