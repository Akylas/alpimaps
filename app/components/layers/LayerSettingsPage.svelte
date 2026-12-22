<script lang="ts">
    // The settings page of a layer (COMPONENTS.md, "Sheet with pages"): what it can do as chips (download, cache only, tile filter, change source of an
    // imagery), its options as rows like the ones of the profile popover, and Clear cache and Remove layer in a footer. Its header says the size of its cache.
    import { ApplicationSettings } from '@nativescript/core';
    import { showError } from '@shared/utils/showError';
    import { onDestroy } from 'svelte';
    import { writable } from 'svelte/store';
    import Button from '~/components/ui/Button.svelte';
    import Chip from '~/components/ui/Chip.svelte';
    import PageHeader from '~/components/ui/PageHeader.svelte';
    import SettingRow from '~/components/ui/SettingRow.svelte';
    import { sheetListPadding } from '~/components/ui/metrics';
    import { type LayerAction, layerCacheSize, layerCapabilities, layerTitle, runLayerAction } from '~/components/layers/layerActions';
    import { lc } from '~/helpers/locale';
    import type { LayerOption, SourceItem } from '~/mapModules/CustomLayersModule';
    import { getMapContext } from '~/mapModules/MapModule';
    import { localMapOnlineFallback, localTerrainOnlineFallback } from '~/mapModules/localData/scan';
    import { windowInset } from '~/variables';
    import LayerOptionRow from './LayerOptionRow.svelte';
    import type { OptionStore } from './layerSettings';

    export let item: SourceItem;
    /** the Add page, to change the source of an imagery */
    export let push: (page: { id: string; [prop: string]: unknown }) => Promise<void>;
    /** the page is done (the layer is gone, the download started): back to the page below, or the sheet closes */
    export let done: () => void;
    /** the arrow of the header: none when the sheet opens on this page */
    export let back: () => void = null;

    let capabilities = layerCapabilities(item);
    // a Local item's tiles can come from the matching online source where no archive has them
    const onlineFallback = item.local ? (item.terrain ? localTerrainOnlineFallback : localMapOnlineFallback) : null;
    let cacheSize = layerCacheSize(item);

    // the style's raw parameter names, readable where they are known
    const OPTION_LABELS: Record<string, string> = {
        opacity: 'opacity',
        contrast: 'contrast',
        heightScale: 'height_scale',
        zoomLevelBias: 'zoom_level_bias',
        highlightColor: 'highlight_color',
        accentColor: 'accent_color',
        shadowColor: 'shadow_color',
        illuminationDirection: 'illumination_direction',
        illuminationMapRotationEnabled: 'light_rotates_with_map',
        hillshadeMethod: 'hillshade_method',
        exaggeration: 'exageration',
        minVisibleZoom: 'min_visible_zoom',
        maxVisibleZoom: 'max_visible_zoom'
    };
    function optionLabel(name: string) {
        return OPTION_LABELS[name] ? lc(OPTION_LABELS[name]) : name;
    }

    const customLayers = getMapContext().mapModule('customLayers');
    // after a reset to the style, the layer only has the style's value once it has drawn
    const STYLE_SETTLE_DELAY = 700;
    let settleTimer: ReturnType<typeof setTimeout>;
    onDestroy(() => clearTimeout(settleTimer));

    // the woven layer's option is the style's until the user sets it
    const isStyleDriven = (option: LayerOption) => !!option.styleParameter && item.layer !== item.terrainLayer;

    function readOption(name: string, option: LayerOption) {
        // layer.get, not layer[k]: a surface handle has no JS properties
        const value = option.read ? option.read(item.layer) : item.layer.get(name);
        const transformed = option.transformBack ? option.transformBack(value) : value;
        // on the slider's grid: an off-step style value would be written back as an override on open
        const factor = option.step < 1 ? Math.round(1 / option.step) : 1;
        const readValue = typeof transformed === 'number' && option.step ? Math.round(transformed * factor) / factor : transformed;
        // a row built on NaN would throw in the native slider
        return readValue === undefined || readValue === null || (typeof readValue === 'number' && !isFinite(readValue)) ? option.default : readValue;
    }
    function persistOption(name: string, option: LayerOption, value) {
        const key = `${item.name}_${name}`;
        if (value === option.default && !isStyleDriven(option)) {
            ApplicationSettings.remove(key);
        } else if (typeof value === 'boolean') {
            ApplicationSettings.setBoolean(key, value);
        } else if (typeof value === 'string') {
            ApplicationSettings.setString(key, value);
        } else {
            ApplicationSettings.setNumber(key, value);
        }
    }
    function createOptionStore(name: string, option: LayerOption): OptionStore {
        const store = writable(readOption(name, option));
        const overridden = writable(ApplicationSettings.hasKey(`${item.name}_${name}`));
        let silent = true;
        store.subscribe((value) => {
            if (!silent) {
                persistOption(name, option, value);
                overridden.set(ApplicationSettings.hasKey(`${item.name}_${name}`));
                customLayers.applyLayerOption(item, name, option, value);
            }
        });
        silent = false;
        function setSilently(value) {
            silent = true;
            store.set(value);
            silent = false;
        }
        return {
            subscribe: store.subscribe,
            set: store.set,
            update: store.update,
            overridden: { subscribe: overridden.subscribe },
            reset() {
                customLayers.resetLayerOption(item, name);
                overridden.set(false);
                if (isStyleDriven(option)) {
                    clearTimeout(settleTimer);
                    settleTimer = setTimeout(() => setSilently(readOption(name, option)), STYLE_SETTLE_DELAY);
                } else {
                    setSilently(option.default);
                }
            }
        };
    }

    const optionRows = Object.entries(item.options || {}).map(([name, option]) => ({ name, option, store: createOptionStore(name, option) }));
    const renderingOptions = optionRows.filter(({ option }) => option.type !== 'color');
    const colorOptions = optionRows.filter(({ option }) => option.type === 'color');

    async function handleAction(layerAction: LayerAction) {
        try {
            await runLayerAction(item, layerAction);
            if (layerAction === 'cache_only_mode' || layerAction === 'tile_filter_mode') {
                capabilities = layerCapabilities(item);
                return;
            }
            done();
        } catch (error) {
            showError(error);
        }
    }
</script>

<gridlayout rows="auto,auto,*,auto">
    <PageHeader onBack={back} subtitle={cacheSize ? lc('cache_size', cacheSize) : null} title={layerTitle(item)} />
    <wraplayout class="layer-chips" row={1}>
        {#if item.imagery}
            <Chip icon="ph-swap" label={lc('change_source')} onTap={() => push({ id: 'add', mode: item.panorama ? 'panorama' : 'hybrid' })} />
        {/if}
        {#if capabilities.downloadable}
            <Chip icon="ph-download-simple" label={lc('download')} onTap={() => handleAction('download_area')} />
        {/if}
        {#if capabilities.canCacheOnly}
            <Chip icon="ph-cloud-slash" label={lc('cache_only_mode')} selected={capabilities.cacheOnlyMode} onTap={() => handleAction('cache_only_mode')} />
        {/if}
        {#if capabilities.filterable}
            <Chip icon="ph-funnel" label={lc('tile_filter_mode')} onTap={() => handleAction('tile_filter_mode')} />
        {/if}
    </wraplayout>
    <scrollview id="scrollView" row={2}>
        <stacklayout>
            {#if onlineFallback}
                <label class="ui-sheet-label" text={lc('online_fallback')} />
                <SettingRow
                    compact
                    checked={$onlineFallback}
                    description={lc('online_fallback_description')}
                    title={lc(item.terrain ? 'local_terrain_online_fallback' : 'local_map_online_fallback')}
                    onSwitch={(checked) => onlineFallback.set(checked)}
                />
            {/if}
            {#if renderingOptions.length}
                <label class="ui-sheet-label" text={lc('rendering')} />
            {/if}
            {#each renderingOptions as { name, option, store } (name)}
                <LayerOptionRow {name} {option} {store} title={optionLabel(name)} />
            {/each}
            {#if colorOptions.length}
                <label class="ui-sheet-label" text={lc('colors')} />
            {/if}
            {#each colorOptions as { name, option, store } (name)}
                <LayerOptionRow {name} {option} {store} title={optionLabel(name)} />
            {/each}
        </stacklayout>
    </scrollview>
    <!-- out of the scroll: they stay in reach while the options scroll -->
    <gridlayout class="layer-footer" columns="*,*" paddingBottom={sheetListPadding($windowInset.bottom)} row={3}>
        <Button
            horizontalAlignment="stretch"
            icon="ph-clock-countdown"
            kind="tonal"
            label={lc('clear_cache')}
            marginRight={4}
            visibility={capabilities.cacheable ? 'visible' : 'collapse'}
            onTap={() => handleAction('clear_cache')}
        />
        <Button
            col={1}
            horizontalAlignment="stretch"
            icon="ph-trash"
            kind="danger"
            label={lc('remove_layer')}
            marginLeft={4}
            visibility={capabilities.removable ? 'visible' : 'collapse'}
            onTap={() => handleAction('delete')}
        />
    </gridlayout>
</gridlayout>
