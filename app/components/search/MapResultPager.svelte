<script lang="ts">
    // The results of a search shown on the map as one pager of floating cards (UX of the results pager): a pill above them says
    // what was searched and which page this is, with the button that closes (and clears) the results. A page is a `PlaceCard`
    // in the shell of a `FloatingCard`: another kind of card (a route) is another content in that shell.
    import { capitalize, lc } from '@nativescript-community/l';
    import { Template } from '@nativescript-community/svelte-native/components';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { showBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte';
    import type { Pager } from '@nativescript-community/ui-pager';
    import { type GridLayout, ObservableArray } from '@nativescript/core';
    import { openUrl } from '@nativescript/core/utils';
    import { compose } from '@nativescript/email';
    import { showError } from '@shared/utils/showError';
    import { openLink } from '@shared/utils/ui';
    import { onDestroy, onMount } from 'svelte';
    import { getDistanceSimple } from '~/helpers/geolib';
    import { isEInk, isGlass } from '~/helpers/theme';
    import { type ElementClickData, type FeatureClickData, getMapContext } from '~/mapModules/MapModule';
    import { registerMapModule, unregisterMapModule } from '~/mapModules/registry';
    import { packageService } from '~/services/PackageService';
    import { geoJSONBounds } from '~/utils/geo';
    import { showToolTip } from '~/utils/ui';
    import FloatingCard from '~/components/ui/FloatingCard.svelte';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import Surface from '~/components/ui/Surface.svelte';
    import { PLACE_CARD_HEIGHT, RESULT_PAGER_GAP, RESULT_PAGER_PEEK, RESULT_PAGER_PILL, RESULT_PAGER_SPACING, resultPagerBottom, resultPagerRise } from '~/components/ui/metrics';
    import PlaceCard from './PlaceCard.svelte';
    import type { PlaceAction, ResultItem } from './placeCardContent';
    import { ResultPins } from './resultPins';

    // mounted lazily, after the map registers its modules, so it registers itself;
    // after directionsPanel, which keeps the onVectorTileClicked dispatch order
    onMount(() => registerMapModule('mapResultsPager', { onVectorTileClicked, onVectorElementClicked }));
    const pins = new ResultPins();
    onDestroy(() => {
        unregisterMapModule('mapResultsPager');
        pins.dispose();
    });

    export let items: ResultItem[] = [];
    /** what was searched: the pill says it */
    export let query = '';

    export let selectedPageIndex: number = 0;

    let oItems: ObservableArray<ResultItem>;
    $: oItems = new ObservableArray<ResultItem>(items);
    // the page whose place the map shows
    let markedIndex = -1;
    let hadResults = false;
    $: if (!items.length) {
        selectedPageIndex = 0;
        markedIndex = -1;
        pins.clear();
        if (hadResults) {
            hadResults = false;
            mapContext.unselectItem();
        }
    } else {
        hadResults = true;
        showResults(items);
    }
    // a swipe, a tap on a pin: the big pin follows the page
    $: if (items.length) {
        pins.select(selectedPageIndex);
    }

    function showResults(results: ResultItem[]) {
        pins.show(results, selectedPageIndex);
        fitAll();
        markShownPlace(results);
    }

    // the place of the page shown is the selected one from the start, without moving the camera off the fit of all results
    function markShownPlace(results: ResultItem[]) {
        const item = results[selectedPageIndex];
        if (item) {
            markedIndex = selectedPageIndex;
            mapContext.selectItem({ item, isFeatureInteresting: true, setSelected: false, showMarker: false, peek: false });
        }
    }

    /** the camera frames every result, above the pager */
    function fitAll() {
        const bounds = geoJSONBounds({ type: 'FeatureCollection', features: items.map((item) => ({ type: 'Feature', properties: {}, geometry: item.geometry })) });
        if (!bounds) {
            return;
        }
        const viewPort = mapContext.getMapViewPort();
        const screen = {
            min: { x: viewPort.left, y: viewPort.top },
            max: { x: viewPort.left + viewPort.width, y: viewPort.top + viewPort.height - resultPagerRise() }
        };
        mapContext.getMap().camera().fitBounds(bounds, { screen, duration: 300 });
    }

    // a result picked on the map is the page of the pager, not an item with a sheet of its own
    function showResultPage(index: number) {
        mapContext.unselectItem();
        selectedPageIndex = index;
    }

    // the page is as wide as the pager less the neighbours' share; Android keeps the spacing out of the peek, iOS inside
    $: peaking = __ANDROID__ ? RESULT_PAGER_PEEK + RESULT_PAGER_SPACING : RESULT_PAGER_PEEK;

    let pager: NativeViewElementNode<Pager>;
    let gridLayout: NativeViewElementNode<GridLayout>;

    export function getNativeView() {
        return gridLayout && gridLayout.nativeView;
    }

    const mapContext = getMapContext();

    async function getItemDetails(item) {
        const itemsModule = mapContext.mapModule('items');
        const details = await itemsModule.fetchOSMDetails(item, mapContext.getMap().camera().zoom());
        if (details) {
            return { ...item, properties: { ...item.properties, ...details.properties } };
        }
    }

    function onCardTap(item) {
        mapContext.selectItem({ item, isFeatureInteresting: true, minZoom: 17, setSelected: false, showMarker: false, preventZoom: false, peek: false });
        const index = oItems.findIndex((i) => i === item);
        if (index !== -1 && index !== selectedPageIndex) {
            selectedPageIndex = index;
        }
    }

    async function onPageSelectedChange(e) {
        selectedPageIndex = e['value'];
        const item = oItems.getItem(selectedPageIndex);
        if (!item) {
            return;
        }

        // the pager reports its first page too: the map already shows that place, it must not zoom to it
        if (selectedPageIndex !== markedIndex) {
            markedIndex = selectedPageIndex;
            mapContext.selectItem({ item, isFeatureInteresting: true, minZoom: 10, setSelected: false, showMarker: false, preventZoom: false, peek: false });
        }
        const itemProperties = item.properties;
        if (!itemProperties.osmid || !itemProperties.address) {
            const itemToChangeIndex = selectedPageIndex;
            const addressIndex = itemProperties.osmid ? 0 : 1;
            try {
                const toUpdate = await Promise.all(
                    [].concat(itemProperties.osmid ? [] : [getItemDetails(item).catch((e) => {})]).concat(itemProperties.address ? [] : [packageService.getItemAddress(item)])
                );
                const newItem = toUpdate[0] ?? item;
                if (toUpdate[addressIndex]) {
                    newItem.properties.address = toUpdate[addressIndex];
                }
                oItems.setItem(itemToChangeIndex, newItem);
            } catch (error) {
                console.error(error);
            }
        }
    }

    async function onAction(action: PlaceAction, item: ResultItem) {
        DEV_LOG && console.log('onAction', action);
        try {
            switch (action.id) {
                case 'info':
                    await showInformation(item);
                    break;
                case 'website':
                    await openLink(action.value);
                    break;
                case 'phone':
                    openUrl('tel:' + action.value);
                    break;
                case 'sms':
                    openUrl('sms:' + action.value);
                    break;
                case 'email':
                    await compose({ to: [action.value] });
                    break;
                case 'wikipedia':
                    await openLink(`https://en.wikipedia.org/wiki/${action.value}`);
                    break;
                case 'wikidata':
                    await openLink(`https://www.wikidata.org/wiki/${action.value}`);
                    break;
                case 'mapillary':
                    await openLink(`https://www.mapillary.com/app/?pKey=${action.value}&focus=photo`);
                    break;
            }
        } catch (err) {
            showError(err);
        }
    }

    async function saveItem(item: ResultItem) {
        try {
            await mapContext.saveItem(item);
        } catch (err) {
            showError(err);
        }
    }

    // the pager only closes by its button: the search is cleared, which empties the pager
    function close() {
        mapContext.clearSearch();
    }

    export function onVectorTileClicked(data: FeatureClickData) {
        const { featurePosition } = data;
        const index = oItems.findIndex((i) => getDistanceSimple(i.geometry.coordinates, featurePosition) <= 10);
        DEV_LOG && console.log('onVectorTileClicked', featurePosition, oItems.length, index);
        if (index >= 0) {
            showResultPage(index);
            return true;
        }
    }

    export function onVectorElementClicked(data: ElementClickData) {
        const { elementPosition } = data;
        const index = oItems.findIndex((i) => getDistanceSimple(i.geometry.coordinates, elementPosition) <= 10);
        DEV_LOG && console.log('onVectorElementClicked', elementPosition, oItems.length, index);
        if (index >= 0) {
            showResultPage(index);
            return true;
        }
    }

    async function showInformation(item) {
        try {
            const ItemInfo = (await import('~/components/items/ItemInfo.svelte')).default;
            const hasOpenHours = __ANDROID__;
            await showBottomSheet({
                parent: mapContext.getMainPage(),
                view: ItemInfo,
                peekHeight: hasOpenHours ? 350 : undefined,
                props: {
                    item,
                    openHoursExpanded: true,
                    height: hasOpenHours ? undefined : 350
                }
            });
        } catch (error) {
            showError(error);
        }
    }
</script>

<gridlayout bind:this={gridLayout} id="mapResultsPager" clipToBounds={false} marginBottom={resultPagerBottom()} rows="auto,auto" visibility={oItems.length > 0 ? 'visible' : 'collapse'} {...$$restProps}>
    <!-- the buttons draw their touch effect outside themselves: nothing here clips -->
    <gridlayout clipToBounds={false} columns="auto,*,auto" height={RESULT_PAGER_PILL} margin={`0 16 ${RESULT_PAGER_GAP} 16`}>
        <!-- tapping the pill frames every result -->
        <Surface class="ui-status-pill" horizontalAlignment="left" interactive={true} kind="floating" onTap={fitAll} shape="capsule">
            <gridlayout isUserInteractionEnabled={!isGlass} on:tap={fitAll}>
                <label class="ui-status-pill-text" text={lc('results_position', capitalize(query), selectedPageIndex + 1, oItems.length)} />
            </gridlayout>
        </Surface>
        <RoundButton col={2} floating={true} icon="ph-x" onTap={close} size="compact" />
    </gridlayout>
    <pager
        bind:this={pager}
        disableAnimation={isEInk}
        height={PLACE_CARD_HEIGHT}
        items={oItems}
        {peaking}
        preserveIndexOnItemsChange={true}
        row={1}
        selectedIndex={selectedPageIndex}
        spacing={RESULT_PAGER_SPACING}
        on:selectedIndexChange={onPageSelectedChange}>
        <Template let:item>
            <FloatingCard height={PLACE_CARD_HEIGHT} onTap={() => onCardTap(item)}>
                <PlaceCard {item} onAction={(action) => onAction(action, item)} onActionHint={showToolTip} onSave={() => saveItem(item)} />
            </FloatingCard>
        </Template>
    </pager>
</gridlayout>
