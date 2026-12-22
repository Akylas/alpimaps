<script lang="ts">
    // The peak finder settings, in the shared tabbed `SettingsSheet`: a header, five tabs, the three switches that matter at a glance,
    // then the sections of the tab. A collectionview rather than a stacklayout: a long list of sliders would be built and measured in
    // full while the sheet opens.
    import { closeBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte';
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
    import { PEAK_FINDER_TABS, type PeakFinderSettingRow, type PeakFinderTabId, peakFinderTabRows } from '~/components/peaks/peakFinderSettingRows';
    import { peakFinderArActive, peakFinderArDark, peakFinderDark, peakFinderDarkActive, peakFinderLook, peakFinderStars, peakFinderSun } from '~/stores/terrainStore';
    import { windowInset } from '~/variables';

    /** the tab the sheet opens on */
    export let tab: PeakFinderTabId = PEAK_FINDER_TABS[0].id;
    let selectedTab = tab;

    $: items = withPositions(peakFinderTabRows(selectedTab, $peakFinderLook));
    $: tabs = PEAK_FINDER_TABS.map((entry) => ({ ...entry, title: lc(entry.title) }));
    // the dark switch is the one of the mode the panorama is in, as the one on the panorama
    $: toggles = [
        {
            id: 'dark',
            icon: 'ph-circle-half',
            title: lc('dark'),
            on: $peakFinderDarkActive,
            onToggle: () => ($peakFinderArActive ? peakFinderArDark.set(!$peakFinderArDark) : peakFinderDark.set(!$peakFinderDark))
        },
        { id: 'sun', icon: 'ph-sun', title: lc('sun_path'), on: $peakFinderSun, onToggle: () => peakFinderSun.set(!$peakFinderSun) },
        { id: 'stars', icon: 'ph-sparkle', title: lc('stars'), on: $peakFinderStars, onToggle: () => peakFinderStars.set(!$peakFinderStars) }
    ];

    function itemTemplateSelector(item: PeakFinderSettingRow) {
        return item.type;
    }
</script>

<SettingsSheet
    let:scrollBar
    heightRatio={0.5}
    icon="ph-mountains"
    onClose={() => closeBottomSheet()}
    onSelect={(id) => (selectedTab = PEAK_FINDER_TABS.find((entry) => entry.id === id)?.id)}
    selected={selectedTab}
    subtitle={lc($peakFinderLook === 'realistic' ? 'peak_finder_look_realistic' : 'peak_finder_look_relief')}
    {tabs}
    title={lc('peak_finder')}
    {toggles}>
    <!-- a key: each tab starts at the top of its own list; the inset goes on the content, the collectionview scrolls under it -->
    {#key selectedTab}
        <collectionview id="collectionView" {itemTemplateSelector} {items} use:scrollBar paddingBottom={sheetListPadding($windowInset.bottom)} ios:contentInsetAdjustmentBehavior={2}>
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
    {/key}
</SettingsSheet>
