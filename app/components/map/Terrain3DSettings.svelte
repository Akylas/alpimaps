<script lang="ts">
    // a collectionview so rows aren't all built while the sheet opens; the gesturerootview lets a
    // slider drag reach the slider instead of the sheet's pan gesture
    import { Template } from '@nativescript-community/svelte-native/components';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import type { GridLayout } from '@nativescript/core';
    import TabStrip from '~/components/ui/TabStrip.svelte';
    import { TAB_BAR_HEIGHT } from '~/components/ui/metrics';
    import { quickReturn } from '~/components/common/quickReturn';
    import { TERRAIN_3D_TABS, type Terrain3DTabId, terrain3dTabRows } from '~/components/map/terrain3dSettingRows';
    import type { PeakFinderSettingRow as SettingRow } from '~/components/peaks/peakFinderSettingRows';
    import PeakFinderSkyTime from '~/components/peaks/PeakFinderSkyTime.svelte';
    import StoreSegment from '~/components/settings/StoreSegment.svelte';
    import StoreSlider from '~/components/settings/StoreSlider.svelte';
    import StoreSwitch from '~/components/settings/StoreSwitch.svelte';
    import { lc } from '~/helpers/locale';
    import { terrainSunTimes } from '~/mapModules/features/terrain3dCelestial';
    import { routeSunLight, terrainCelestial, terrainLighting, terrainShadows } from '~/stores/terrainStore';
    import { colors, screenHeightDips, windowInset } from '~/variables';

    let { colorBackground, colorSurface } = $colors;
    $: ({ colorBackground, colorSurface } = $colors);
    let selectedTab: Terrain3DTabId = TERRAIN_3D_TABS[0].id;
    let barHolder: NativeViewElementNode<GridLayout>;

    // rebuilt when the tab changes, or lighting or shadows switch, which show or hide their knobs
    $: rows = terrain3dTabRows(selectedTab, { lighting: $terrainLighting, shadows: $terrainShadows, celestial: $terrainCelestial }, $routeSunLight !== null);

    function itemTemplateSelector(item: SettingRow) {
        return item.type;
    }
</script>

<gesturerootview class="bottomsheet" height={Math.round(screenHeightDips * 0.4)} rows="auto,*">
    <!-- a key: each tab starts at the top of its own list -->
    {#key selectedTab}
        <!-- the inset goes on the content: the collectionview scrolls under it -->
        <collectionview
            {itemTemplateSelector}
            items={rows}
            paddingBottom={10 + (__ANDROID__ ? $windowInset.bottom : 0)}
            paddingTop={TAB_BAR_HEIGHT}
            row={1}
            use:quickReturn={{ bar: () => barHolder?.nativeView, height: TAB_BAR_HEIGHT }}
            ios:contentInsetAdjustmentBehavior={2}
        >
            <Template key="sectionheader" let:item>
                <label class="sectionHeader" text={item.title} />
            </Template>
            <Template key="switch" let:item>
                <StoreSwitch description={item.description} store={item.store} title={item.title} />
            </Template>
            <Template key="segment" let:item>
                <StoreSegment description={item.description} options={item.options} store={item.store} title={item.title} />
            </Template>
            <Template key="suntime" let:item>
                <PeakFinderSkyTime times={terrainSunTimes} title={item.title} />
            </Template>
            <Template key="slider" let:item>
                <StoreSlider description={item.description} format={item.format} max={item.max} min={item.min} step={item.step} store={item.store} title={item.title} />
            </Template>
        </collectionview>
    {/key}
    <gridlayout bind:this={barHolder} backgroundColor={__IOS__ ? colorBackground : colorSurface} height={TAB_BAR_HEIGHT} row={1} verticalAlignment="top">
        <TabStrip onSelect={(id) => (selectedTab = TERRAIN_3D_TABS.find((tab) => tab.id === id)?.id)} selected={selectedTab} tabs={TERRAIN_3D_TABS.map((tab) => ({ ...tab, title: lc(tab.title) }))} />
    </gridlayout>
</gesturerootview>
