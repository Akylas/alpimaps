<script lang="ts">
    // a collectionview so rows aren't all built while the sheet opens (the sheet is the shared `SettingsSheet`)
    import { Template } from '@nativescript-community/svelte-native/components';
    import SettingsSheet from '~/components/ui/SettingsSheet.svelte';
    import { sheetListPadding } from '~/components/ui/metrics';
    import { sheetRowClass, withPositions } from '~/components/ui/sections';
    import { TERRAIN_3D_TABS, type Terrain3DTabId, terrain3dTabRows } from '~/components/map/terrain3dSettingRows';
    import type { PeakFinderSettingRow as SettingRow } from '~/components/peaks/peakFinderSettingRows';
    import PeakFinderSkyTime from '~/components/peaks/PeakFinderSkyTime.svelte';
    import StoreSegment from '~/components/settings/StoreSegment.svelte';
    import StoreSlider from '~/components/settings/StoreSlider.svelte';
    import StoreSwitch from '~/components/settings/StoreSwitch.svelte';
    import { lc } from '~/helpers/locale';
    import { terrainSunTimes } from '~/mapModules/features/terrain3dCelestial';
    import { routeSunLight, terrainCelestial, terrainLighting, terrainShadows } from '~/stores/terrainStore';
    import { windowInset } from '~/variables';

    let selectedTab: Terrain3DTabId = TERRAIN_3D_TABS[0].id;

    // rebuilt when the tab changes, or lighting or shadows switch, which show or hide their knobs
    $: rows = withPositions(terrain3dTabRows(selectedTab, { lighting: $terrainLighting, shadows: $terrainShadows, celestial: $terrainCelestial }, $routeSunLight !== null));

    function itemTemplateSelector(item: SettingRow) {
        return item.type;
    }
</script>

<SettingsSheet let:scrollBar onSelect={(id) => (selectedTab = TERRAIN_3D_TABS.find((tab) => tab.id === id)?.id)} selected={selectedTab} tabs={TERRAIN_3D_TABS.map((tab) => ({ ...tab, title: lc(tab.title) }))}>
    <!-- a key: each tab starts at the top of its own list -->
    {#key selectedTab}
        <!-- the inset goes on the content: the collectionview scrolls under it -->
        <collectionview
            {itemTemplateSelector}
            items={rows}
            use:scrollBar
            paddingBottom={sheetListPadding($windowInset.bottom)}
            ios:contentInsetAdjustmentBehavior={2}
        >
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
                <PeakFinderSkyTime class={sheetRowClass(item.position)} times={terrainSunTimes} title={item.title} />
            </Template>
            <Template key="slider" let:item>
                <StoreSlider class={sheetRowClass(item.position)} description={item.description} format={item.format} max={item.max} min={item.min} step={item.step} store={item.store} title={item.title} />
            </Template>
        </collectionview>
    {/key}
</SettingsSheet>
