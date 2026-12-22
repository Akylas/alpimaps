<script lang="ts">
    // The root page of the layers sheet (COMPONENTS.md, "Sheet with pages"): the map-wide switches, the way to the offline data, the hybrid imagery and the
    // stack of layers, top first. A row of the stack opens its settings on a tap and its menu on a hold; its grip drags it at once.
    import { CollectionViewWithSwipeMenu } from '@nativescript-community/ui-collectionview-swipemenu';
    import { Template } from '@nativescript-community/svelte-native/components';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { HorizontalPosition, VerticalPosition } from '@nativescript-community/ui-popover';
    import { AccessibilityRole, ContentView, type GestureEventData } from '@nativescript/core';
    // not from the barrel: ui/gestures/index.d.ts redeclares TouchGestureEventData with an unexported
    // Pointer type that startDragging does not accept
    import type { TouchGestureEventData } from '@nativescript/core/ui/gestures/gestures-types';
    import { setNumber } from '@nativescript/core/application-settings';
    import { ObservableArray } from '@nativescript/core/data/observable-array';
    import { debounce } from '@nativescript/core/utils';
    import { showError } from '@shared/utils/showError';
    import { onDestroy, onMount } from 'svelte';
    import StoreValue from '~/components/common/StoreValue.svelte';
    import Button from '~/components/ui/Button.svelte';
    import Chip from '~/components/ui/Chip.svelte';
    import { classes } from '~/components/ui/classes';
    import PageHeader from '~/components/ui/PageHeader.svelte';
    import Row from '~/components/ui/Row.svelte';
    import type { MenuAction } from '~/components/ui/menuLayout';
    import { sheetListPadding } from '~/components/ui/metrics';
    import { lc } from '~/helpers/locale';
    import { onThemeChanged } from '~/helpers/theme';
    import type { SourceItem } from '~/mapModules/CustomLayersModule';
    import type CustomLayersModule from '~/mapModules/CustomLayersModule';
    import { LOCAL_DATA_SUPPORTED, hybridImagery, localInventory, mapCapabilities } from '~/mapModules/CustomLayersModule';
    import { disabledLocalData } from '~/mapModules/localData/scan';
    import { getMapContext } from '~/mapModules/MapModule';
    import { nutiProps, pitchEnabled, styleHasParameter, styleParameterKeys } from '~/stores/mapStore';
    import { openLink, showActionMenu } from '~/utils/ui/index.common';
    import { fontScaleMaxed, fonts, windowInset } from '~/variables';
    import { type LayerAction, layerCapabilities, layerTitle, runLayerAction } from './layerActions';
    import { archivesSummary } from './offlineData';

    export let push: (page: { id: string; [prop: string]: unknown }) => Promise<void>;

    const mapContext = getMapContext();
    let collectionView: NativeViewElementNode<CollectionViewWithSwipeMenu>;
    let customLayers: CustomLayersModule = null;
    let customSources = new ObservableArray<SourceItem>();

    onMount(() => {
        customLayers = mapContext.mapModule('customLayers');
        customSources = customLayers?.customSources ?? customSources;
    });
    onDestroy(() => {
        customLayers = null;
    });

    const updateItem = debounce(function (item: SourceItem) {
        customSources?.some((source, index) => {
            if (source === item) {
                customSources.setItem(index, item);
                return true;
            }
        });
    }, 500);
    function onLayerOpacityChanged(item: SourceItem, event) {
        const opacity = event.value;
        if (item.layer.opacity() === opacity) {
            return;
        }
        const wasVisible = item.layer.opacity() > 0;
        item.layer.opacity(opacity).visible(opacity > 0);
        setNumber(item.name + '_opacity', opacity);
        // the terrain slots follow the top-most shown base map
        if (wasVisible !== opacity > 0 && item.layer.is('massif::CompositeVectorTileLayer')) {
            customLayers?.updateTerrainAttachment();
        }
        mapContext.getMap().requestRedraw();
        updateItem(item);
    }

    // what the map uses out of the folder: disabled archives left out
    $: offlineSummary = (() => {
        const archives = [...($localInventory?.world ?? []), ...($localInventory?.regions ?? []).filter((region) => !$disabledLocalData.has(region.id)).flatMap((region) => region.archives)].filter(
            (archive) => !$disabledLocalData.has(archive.id)
        );
        return archives.length ? archivesSummary(archives) : lc('offline_data_none');
    })();

    function showAddLayer() {
        push({ id: 'add', mode: 'layer' });
    }
    function showOfflineData() {
        push({ id: 'offline' });
    }
    // the end of a drag also reaches the row as a tap
    let dragging = false;
    function showSourceOptions(item: SourceItem) {
        if (dragging) {
            return;
        }
        push({ id: 'settings', item });
    }
    function onItemReordered(event) {
        // fires on every move, and once more at the drop with no view: the plugin clears it after the first call
        const row = event.view as ContentView | null;
        if (row?.content) {
            row.content.opacity = 1;
        }
        collectionView.nativeView.setBottomSheetDragLocked(false);
        setTimeout(() => (dragging = false), 300);
    }
    function onItemReorderStarting(event) {
        (event.view as ContentView).content.opacity = 0.6;
    }
    function isTouchEvent(event: unknown): event is TouchGestureEventData {
        return typeof event === 'object' && event !== null && 'getAllPointers' in event;
    }
    function onGripTouch(item: SourceItem, event: TouchGestureEventData | GestureEventData) {
        if (!isTouchEvent(event)) {
            return;
        }
        // the drag starts with the finger down: the rest of the touch moves the row, not the sheet
        if (event.action === 'down') {
            dragging = true;
            collectionView.nativeView.setBottomSheetDragLocked(true);
            collectionView.nativeView.startDragging(customSources.indexOf(item), event.getAllPointers()?.[0]);
        } else if (event.action === 'up' || event.action === 'cancel') {
            collectionView.nativeView.setBottomSheetDragLocked(false);
            setTimeout(() => (dragging = false), 300);
        }
    }
    function onLinkTap(event) {
        openLink(event.link);
    }
    onThemeChanged(() => collectionView?.nativeView.refreshVisibleItems());

    // the red button under a row shows only while the row is pulled: the card is see-through on iOS
    function drawerTranslationFunction(side, width, value, delta) {
        return {
            mainContent: { translateX: side === 'right' ? -delta : delta },
            leftDrawer: { opacity: delta > 0 ? 1 : 0 },
            backDrop: { translateX: side === 'right' ? -delta : delta, opacity: 0 }
        };
    }

    function deleteSource(item: SourceItem) {
        customLayers.deleteSource(item);
    }

    // the opacity a hidden layer comes back to
    const opacityBeforeHide = new Map<string, number>();
    function toggleLayerVisible(item: SourceItem) {
        const opacity = item.layer.opacity();
        if (opacity > 0) {
            opacityBeforeHide.set(item.name, opacity);
        }
        onLayerOpacityChanged(item, { value: opacity > 0 ? 0 : (opacityBeforeHide.get(item.name) ?? 1) });
        collectionView?.nativeView?.refreshVisibleItems();
    }

    async function showLayerMenu(item: SourceItem, event) {
        try {
            const capabilities = layerCapabilities(item);
            const hidden = item.layer.opacity() === 0;
            const actions: (MenuAction & { id: 'toggle_visible' | LayerAction })[] = [
                { id: 'toggle_visible', name: hidden ? lc('show') : lc('hide'), icon: hidden ? 'ph-eye' : 'ph-eye-slash' },
                ...(capabilities.downloadable ? [{ id: 'download_area' as const, name: lc('download_area'), icon: 'ph-download-simple' }] : []),
                ...(capabilities.cacheable ? [{ id: 'clear_cache' as const, name: lc('clear_cache'), icon: 'ph-clock-countdown' }] : []),
                ...(capabilities.removable ? [{ id: 'delete' as const, name: lc('remove_layer'), icon: 'ph-trash', danger: true }] : [])
            ];
            const option = await showActionMenu(
                { title: layerTitle(item), icon: 'ph-stack', actions },
                { anchor: event.object, vertPos: VerticalPosition.BELOW, horizPos: HorizontalPosition.ALIGN_RIGHT }
            );
            if (option?.id === 'toggle_visible') {
                toggleLayerVisible(item);
            } else if (option) {
                await runLayerAction(item, option.id);
            }
        } catch (error) {
            showError(error);
        }
    }

    const nutiIconParams = ['contours', 'buildings'] as const;
</script>

<gridlayout rows="auto,auto,auto,auto,auto,*">
    <PageHeader title={lc('layers')}>
        <Button col={2} icon="ph-plus" kind="tonal" label={lc('add')} onTap={showAddLayer} />
    </PageHeader>
    <!-- the map-wide switches -->
    <wraplayout class="layer-chips" row={1}>
        {#each nutiIconParams
            .filter((key) => styleHasParameter($styleParameterKeys, key))
            .map((key) => ({ ...nutiProps.getSettingsOptions(key), id: key }))
            .filter((setting) => setting.visible?.($mapCapabilities) ?? true) as option}
            <StoreValue store={option.store} let:value>
                <Chip icon={option.icon} label={lc(option.id)} selected={value} onLongPress={(event) => option.onLongPress?.(event)} onTap={() => option.store.set(!value)} />
            </StoreValue>
        {/each}
        <Chip icon="ph-perspective" label={lc('pitch')} selected={$pitchEnabled} onTap={() => pitchEnabled.set(!$pitchEnabled)} />
    </wraplayout>
    {#if LOCAL_DATA_SUPPORTED}
        <Row class="layer-link" carded chevron icon="ph-database" position="only" row={2} subtitle={offlineSummary} title={lc('offline_data')} on:tap={showOfflineData} />
    {/if}
    <!-- the hybrid variant's imagery: under the whole stack, so not one of its rows -->
    {#if $hybridImagery}
        <Row
            class="layer-link"
            carded
            chevron
            icon="ph-planet"
            position="only"
            row={3}
            subtitle={layerTitle($hybridImagery)}
            title={lc('hybrid_imagery')}
            on:tap={() => showSourceOptions($hybridImagery)}
        />
    {/if}
    <label class="ui-section-label layer-stack-label" row={4} text={lc('layer_stack')} />
    <collectionview
        bind:this={collectionView}
        id="collectionView"
        items={customSources}
        paddingBottom={sheetListPadding($windowInset.bottom)}
        row={5}
        ios:contentInsetAdjustmentBehavior={2}
        reorderEnabled={true}
        rowHeight={96 * Math.sqrt($fontScaleMaxed)}
        on:itemReordered={onItemReordered}
        on:itemReorderStarting={onItemReorderStarting}
    >
        <Template let:item>
            <swipemenu
                id={item.name}
                closeAnimationDuration={100}
                gestureHandlerOptions={{
                    failOffsetYStart: -40,
                    failOffsetYEnd: 40,
                    minDist: 50
                }}
                leftSwipeDistance={item.local ? 0.0001 : 130}
                openAnimationDuration={100}
                startingSide={item.startingSide}
                translationFunction={drawerTranslationFunction}
            >
                <gridlayout prop:mainContent class="layer-slot">
                    <!-- a tap opens the settings, a hold the menu; the glyph at the end says there is more behind the row -->
                    <gridlayout class="layer-card" columns="auto,*,auto" rows="auto,auto" on:longPress={(event) => showLayerMenu(item, event)} on:tap={() => showSourceOptions(item)}>
                        <!-- drag to reorder -->
                        <label class="layer-grip" accessibilityLabel={lc('reorder')} fontFamily={$fonts.ph} rowSpan={2} text="ph-dots-six-vertical" on:touch={(event) => onGripTouch(item, event)} />
                        <gridlayout col={1} columns="*,auto" rows="auto,auto">
                            <label
                                class={classes('layer-name', item.layer.opacity() === 0 && 'hidden', __IOS__ && 'ignoreA11yFontScale')}
                                fontSize={15 * $fontScaleMaxed}
                                lineBreak="end"
                                maxLines={1}
                                text={layerTitle(item)}
                            />
                            <label class="layer-value" col={1} text={Math.round(item.layer.opacity() * 100) + ' %'} />
                            <label
                                class="layer-attribution"
                                colSpan={2}
                                html={item.provider.attribution}
                                {...{ linkUnderline: false }}
                                maxLines={1}
                                row={1}
                                visibility={item.provider.attribution ? 'visible' : 'collapse'}
                                on:linkTap={onLinkTap}
                            />
                        </gridlayout>
                        <slider
                            accessibilityLabel={`${layerTitle(item)} · ${lc('opacity')}`}
                            col={1}
                            maxValue={1}
                            minValue={0}
                            row={1}
                            value={item.layer.opacity()}
                            verticalAlignment="middle"
                            on:valueChange={(event) => onLayerOpacityChanged(item, event)}
                        />
                        <label class="layer-settings-glyph" col={2} fontFamily={$fonts.ph} rowSpan={2} text="ph-sliders-horizontal" />
                        <progress class="ui-progress" col={1} row={1} value={item.downloadProgress} verticalAlignment="bottom" visibility={item.downloading > 0 ? 'visible' : 'collapse'} />
                    </gridlayout>
                </gridlayout>
                <label
                    prop:leftDrawer
                    id="deleteBtn"
                    class="layer-delete"
                    accessibilityLabel={lc('delete')}
                    accessibilityRole={AccessibilityRole.Button}
                    fontFamily={$fonts.ph}
                    opacity={0}
                    text="ph-trash"
                    on:tap={() => deleteSource(item)}
                />
            </swipemenu>
        </Template>
    </collectionview>
</gridlayout>
