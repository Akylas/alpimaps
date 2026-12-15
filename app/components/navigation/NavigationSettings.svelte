<script lang="ts">
    // a collectionview so rows aren't all built while the sheet opens; the gesturerootview lets a
    // slider drag reach the slider instead of the sheet's pan gesture
    import { Template } from '@nativescript-community/svelte-native/components';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { showBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte';
    import type { GridLayout } from '@nativescript/core';
    import TabStrip from '~/components/ui/TabStrip.svelte';
    import { TAB_BAR_HEIGHT } from '~/components/ui/metrics';
    import { quickReturn } from '~/components/common/quickReturn';
    import { NAVIGATION_TABS, type NavigationSettingRow, navigationTabRows, navigationTabTitle } from '~/components/navigation/navigationSettingRows';
    import StoreSegment from '~/components/settings/StoreSegment.svelte';
    import StoreSlider from '~/components/settings/StoreSlider.svelte';
    import StoreSwitch from '~/components/settings/StoreSwitch.svelte';
    import { NavigationSection, navigationPages, visibleParams } from '~/stores/navigationStore';
    import { colors, fonts, screenHeightDips, windowInset } from '~/variables';

    let { colorBackground, colorOnSurface, colorOnSurfaceVariant, colorSurface } = $colors;
    $: ({ colorBackground, colorOnSurface, colorOnSurfaceVariant, colorSurface } = $colors);
    let selectedTab: NavigationSection = NAVIGATION_TABS[0].id;
    let barHolder: NativeViewElementNode<GridLayout>;

    // rebuilt when the tab changes, or when the dock's pages do (their summary is a row)
    let rows: NavigationSettingRow[] = [];
    $: {
        void $navigationPages;
        rows = navigationTabRows(selectedTab);
    }

    function itemTemplateSelector(item: { type: string }) {
        return item.type;
    }

    async function showPages() {
        const DockPagesSheet = (await import('~/components/navigation/DockPagesSheet.svelte')).default;
        await showBottomSheet({ view: DockPagesSheet });
    }

    function resetTab() {
        visibleParams()
            .filter((param) => param.section === selectedTab)
            .forEach((param) => param.store.reset());
        // the rows hold the stores, whose value the sliders follow: only a rebuild brings the defaults back
        rows = navigationTabRows(selectedTab);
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
            <Template key="switch" let:item>
                <StoreSwitch description={item.description} store={item.store} title={item.title} />
            </Template>
            <Template key="segment" let:item>
                <StoreSegment description={item.description} options={item.options} store={item.store} title={item.title} />
            </Template>
            <Template key="slider" let:item>
                <StoreSlider description={item.description} format={item.format} max={item.max} min={item.min} step={item.step} store={item.store} title={item.title} />
            </Template>
            <Template key="pages" let:item>
                <gridlayout columns="*,auto" padding="6 16 6 16" rows="auto,auto" on:tap={showPages}>
                    <label color={colorOnSurface} fontSize={16} text={item.title} />
                    <label color={colorOnSurfaceVariant} fontSize={13} row={1} text={item.description} textWrap={true} />
                    <label color={colorOnSurfaceVariant} col={1} fontFamily={$fonts.mdi} fontSize={24} rowSpan={2} text="mdi-chevron-right" verticalAlignment="center" />
                </gridlayout>
            </Template>
            <Template key="reset" let:item>
                <label color={colorOnSurfaceVariant} fontSize={14} padding="12 16 6 16" on:tap={resetTab}>
                    <span fontFamily={$fonts.mdi} fontSize={18} text="mdi-cancel" />
                    <span text={' ' + item.title} />
                </label>
            </Template>
        </collectionview>
    {/key}
    <gridlayout bind:this={barHolder} backgroundColor={__IOS__ ? colorBackground : colorSurface} height={TAB_BAR_HEIGHT} row={1} verticalAlignment="top">
        <TabStrip
            onSelect={(id) => (selectedTab = NAVIGATION_TABS.find((tab) => tab.id === id)?.id)}
            selected={selectedTab}
            tabs={NAVIGATION_TABS.map((tab) => ({ id: tab.id, icon: tab.icon, title: navigationTabTitle(tab.id) }))} />
    </gridlayout>
</gesturerootview>
