<script lang="ts">
    // a collectionview so rows aren't all built while the sheet opens (the sheet is the shared `SettingsSheet`)
    import { Template } from '@nativescript-community/svelte-native/components';
    import { showBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte';
    import SettingsSheet from '~/components/ui/SettingsSheet.svelte';
    import { sheetListPadding } from '~/components/ui/metrics';
    import { sheetRowClass, withPositions } from '~/components/ui/sections';
    import { NAVIGATION_TABS, type NavigationSettingRow, navigationTabRows, navigationTabTitle } from '~/components/navigation/navigationSettingRows';
    import StoreSegment from '~/components/settings/StoreSegment.svelte';
    import StoreSlider from '~/components/settings/StoreSlider.svelte';
    import StoreSwitch from '~/components/settings/StoreSwitch.svelte';
    import { NavigationSection, navigationPages, visibleParams } from '~/stores/navigationStore';
    import { colors, fonts, windowInset } from '~/variables';

    let { colorOnSurface, colorOnSurfaceVariant } = $colors;
    $: ({ colorOnSurface, colorOnSurfaceVariant } = $colors);
    let selectedTab: NavigationSection = NAVIGATION_TABS[0].id;

    // rebuilt when the tab changes, or when the dock's pages do (their summary is a row)
    let rows: NavigationSettingRow[] = [];
    $: {
        void $navigationPages;
        rows = withPositions(navigationTabRows(selectedTab));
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
        rows = withPositions(navigationTabRows(selectedTab));
    }
</script>

<SettingsSheet
    let:scrollBar
    onSelect={(id) => (selectedTab = NAVIGATION_TABS.find((tab) => tab.id === id)?.id)}
    selected={selectedTab}
    tabs={NAVIGATION_TABS.map((tab) => ({ id: tab.id, icon: tab.icon, activeIcon: tab.activeIcon, title: navigationTabTitle(tab.id) }))}>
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
            <Template key="switch" let:item>
                <StoreSwitch class={sheetRowClass(item.position)} description={item.description} store={item.store} title={item.title} />
            </Template>
            <Template key="segment" let:item>
                <StoreSegment class={sheetRowClass(item.position)} description={item.description} options={item.options} store={item.store} title={item.title} />
            </Template>
            <Template key="slider" let:item>
                <StoreSlider class={sheetRowClass(item.position)} description={item.description} format={item.format} max={item.max} min={item.min} step={item.step} store={item.store} title={item.title} />
            </Template>
            <Template key="pages" let:item>
                <gridlayout class={sheetRowClass(item.position)} columns="*,auto" padding="6 16 6 16" rows="auto,auto" on:tap={showPages}>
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
</SettingsSheet>
