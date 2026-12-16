<script lang="ts">
    // a collectionview rather than a stacklayout: a long list of sliders would be built and measured in full while the sheet
    // opens (the sheet is the shared `SettingsSheet`)
    import { Template } from '@nativescript-community/svelte-native/components';
    import StoreSegment from '~/components/settings/StoreSegment.svelte';
    import StoreSlider from '~/components/settings/StoreSlider.svelte';
    import StoreSwitch from '~/components/settings/StoreSwitch.svelte';
    import SettingsSheet from '~/components/ui/SettingsSheet.svelte';
    import { sheetListPadding } from '~/components/ui/metrics';
    import { sheetRowClass, withPositions } from '~/components/ui/sections';
    import { lc } from '~/helpers/locale';
    import PeakFinderSkyTime from '~/components/peaks/PeakFinderSkyTime.svelte';
    import PeakFinderSource from '~/components/peaks/PeakFinderSource.svelte';
    import { type PeakFinderSettingRow, peakFinderSettingRows } from '~/components/peaks/peakFinderSettingRows';
    import { peakFinderLook } from '~/stores/terrainStore';
    import { windowInset } from '~/variables';

    $: rows = withPositions(peakFinderSettingRows($peakFinderLook));

    function itemTemplateSelector(item: PeakFinderSettingRow) {
        return item.type;
    }
</script>

<SettingsSheet let:scrollBar heightRatio={0.3} icon="ph-mountains" title={lc('peak_finder')}>
    <!-- the inset goes on the content: the collectionview scrolls under it -->
    <collectionview {itemTemplateSelector} items={rows} use:scrollBar paddingBottom={sheetListPadding($windowInset.bottom)} ios:contentInsetAdjustmentBehavior={2}>
        <Template key="sectionheader" let:item>
            <label class="ui-sheet-label" text={item.title} />
        </Template>
        <Template key="switch" let:item>
            <StoreSwitch class={sheetRowClass(item.position)} description={item.description} store={item.store} title={item.title} />
        </Template>
        <Template key="segment" let:item>
            <StoreSegment class={sheetRowClass(item.position)} description={item.description} options={item.options} store={item.store} title={item.title} />
        </Template>
        <Template key="suntime" let:item>
            <PeakFinderSkyTime class={sheetRowClass(item.position)} title={item.title} />
        </Template>
        <Template key="source" let:item>
            <PeakFinderSource class={sheetRowClass(item.position)} description={item.description} title={item.title} />
        </Template>
        <Template key="slider" let:item>
            <StoreSlider class={sheetRowClass(item.position)} description={item.description} format={item.format} max={item.max} min={item.min} step={item.step} store={item.store} title={item.title} />
        </Template>
    </collectionview>
</SettingsSheet>
