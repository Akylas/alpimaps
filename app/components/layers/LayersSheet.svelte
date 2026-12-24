<script lang="ts">
    // The layers sheet: one sheet whose pages slide (COMPONENTS.md, "Sheet with pages"): the layers, the settings of a layer, the Add a layer picker
    // and the offline data. Opened on the settings of `item` when it is given (the peak finder's imagery). The system back goes back a page first.
    import { closeBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte';
    import PageStack from '~/components/ui/PageStack.svelte';
    import type { PageSpec } from '~/components/ui/pageSlide';
    import SettingsSheet from '~/components/ui/SettingsSheet.svelte';
    import { hybridImagery, panoramaImagery } from '~/mapModules/CustomLayersModule';
    import type { SourceItem } from '~/mapModules/CustomLayersModule';
    import AddLayerPage from './AddLayerPage.svelte';
    import LayerSettingsPage from './LayerSettingsPage.svelte';
    import LayersPage from './LayersPage.svelte';
    import OfflineDataPage from './OfflineDataPage.svelte';

    export let item: SourceItem = null;

    const root: PageSpec = item ? { id: 'settings', item } : { id: 'layers' };
    let pages: PageStack;

    function isSourceItem(value: unknown): value is SourceItem {
        return typeof value === 'object' && value !== null && 'layer' in value;
    }
    // an imagery whose source changed is a new item: its settings follow it
    function currentItem(page: PageSpec, hybrid: SourceItem, panorama: SourceItem) {
        const opened = page.item;
        if (!isSourceItem(opened)) {
            return null;
        }
        return opened.imagery ? ((opened.panorama ? panorama : hybrid) ?? opened) : opened;
    }
    // a page that has nowhere to go back to is the sheet itself
    function finish(back: () => void) {
        if (back) {
            back();
        } else {
            closeBottomSheet();
        }
    }
</script>

<SettingsSheet heightRatio={0.5} onBack={() => pages?.back() ?? false} {...$$restProps}>
    <PageStack bind:this={pages} {root} let:back let:page let:push>
        {#if page.id === 'layers'}
            <LayersPage {push} />
        {:else if page.id === 'add'}
            <AddLayerPage {back} mode={page.mode === 'hybrid' || page.mode === 'panorama' ? page.mode : 'layer'} />
        {:else if page.id === 'settings'}
            {@const shown = currentItem(page, $hybridImagery, $panoramaImagery)}
            {#key shown}
                <LayerSettingsPage {back} done={() => finish(back)} item={shown} {push} />
            {/key}
        {:else if page.id === 'offline'}
            <OfflineDataPage {back} />
        {/if}
    </PageStack>
</SettingsSheet>
