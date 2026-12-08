<script context="module" lang="ts">
    import type { CollectionView } from '@nativescript-community/ui-collectionview';
    import { Template } from '@nativescript-community/svelte-native/components';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { type EventData, type GridLayout, ObservableArray, Utils } from '@nativescript/core';
    import { cancelAnimationFrame, requestAnimationFrame } from '@nativescript/core/animation-frame';
    import { type Readable, type Writable, derived, get } from 'svelte/store';
    import CardRow from '~/components/common/CardRow.svelte';
    import StoreValue from '~/components/common/StoreValue.svelte';
    import SegmentBar from '~/components/common/SegmentBar.svelte';
    import TabBar, { TAB_BAR_HEIGHT } from '~/components/common/TabBar.svelte';
    import { quickReturn, scrollStep } from '~/components/common/quickReturn';
    import TileToggle from '~/components/common/TileToggle.svelte';
    import ZoomStepper from '~/components/common/ZoomStepper.svelte';
    import { MAP_OPTION_PLACEMENT, type MapOptionBase, type MapOptionItem, type MapOptionTabId, ZOOM_GROUP, itemsChange, tabItems, visibleTabs } from '~/components/map/mapOptionRows';
    import StoreSlider from '~/components/settings/StoreSlider.svelte';
    import SwitchRow from '~/components/common/SwitchRow.svelte';
    import { lc } from '~/helpers/locale';
    import { mapCapabilities } from '~/mapModules/CustomLayersModule';
    import {
        colorBoostContrast,
        colorBoostSaturation,
        innerNutiProps,
        layerProps,
        nutiProps,
        pitchEnabled,
        preloading,
        rotateEnabled,
        showItemsLayer,
        styleHasParameter,
        styleParameterKeys,
        styleParameterValues
    } from '~/stores/mapStore';
    import { showSnack } from '~/utils/ui';
    import { activeTravelProfile, travelMode, travelModeLocked } from '~/stores/travelModeStore';
    import { massifVariant } from '~/utils/massif';
    import { colors, fonts, screenHeightDips, windowInset } from '~/variables';

    type OptionStore = Writable<any> & { overridden?: Readable<boolean>; reset?: () => void };
    interface Option extends MapOptionBase {
        key: string;
        title: string;
        icon?: string;
        store: OptionStore;
        min?: number;
        max?: number;
        step?: number;
        format?: (value: number) => string;
        options?: { value: string | number; title: string; icon?: string }[];
        onLongPress?: (event) => unknown;
    }

    // the tiles are short: the titles of the settings screen do not fit one line
    const SHORT_TITLES: Record<string, string> = {
        contours: 'contours',
        mtb_markings: 'mtb_markings',
        buildings: 'buildings',
        show_routes: 'routes',
        ...Object.fromEntries(
            [
                'poi_label_color',
                'sac_scale_labels',
                'road_shields',
                'route_shields',
                'items_show_km_shields',
                'show_boundaries',
                'sub_boundaries',
                'polygons_border',
                'show_tram',
                'show_underground',
                'emphasis_rails',
                'highlight_drinking_water',
                'campsite_allow_overlap',
                'show_caravan_site',
                'building_ao'
            ].map((key) => [key, 'map_tile_' + key])
        )
    };
    const PERCENT_KEYS = ['contoursOpacity', 'building_opacity'];
    const SEGMENTS = {
        routes_type: [
            { value: 0, title: lc('all') },
            { value: 1, title: lc('bicycle') },
            { value: 2, title: lc('hiking') }
        ],
        oneway_emphasis: [
            { value: 0, title: '0' },
            { value: 1, title: '1' },
            { value: 2, title: '2' }
        ]
    };

    const percent = (value: number) => `${Math.round(value * 100)} %`;
    const decimal = (value: number) => value.toFixed(1);
    const whole = (value: number) => String(Math.round(value));
    const decimal2 = (value: number) => value.toFixed(2);

    function withReset<T>(store: Writable<T>, defaultValue: T): OptionStore {
        return {
            subscribe: store.subscribe,
            set: store.set,
            update: store.update,
            reset: () => store.set(defaultValue),
            overridden: derived(store, (value) => value != null && value !== defaultValue)
        };
    }

    // a boolean left to the style until set: the switch shows what the style draws with, a long press goes back to it
    function styleOwnedStore(key: string, stored: Writable<unknown>, fromNuti: (value: string) => boolean): OptionStore {
        const isOverridden = (value) => value != null && value !== -1;
        const live = (values: Record<string, string>) => (fromNuti ? fromNuti(values[key]) : values[key] != null && values[key] !== '0' && values[key] !== '');
        // through the props store's own setter: it persists, and tells the style the value is no longer the style's
        const store: OptionStore = {
            subscribe: derived([stored, styleParameterValues], ([value, values]) => (isOverridden(value) ? !!value : live(values))).subscribe,
            set: (value) => Reflect.set(nutiProps, key, value),
            update: (updater) => store.set(updater(get(store))),
            reset: () => Reflect.set(nutiProps, key, null),
            overridden: derived(stored, isOverridden)
        };
        return store;
    }

    function nutiOption(key: string): Option | null {
        const nutiKey = nutiProps.getKeys().find((candidate) => candidate === key);
        if (!nutiKey || !styleHasParameter(get(styleParameterKeys), nutiKey)) {
            return null;
        }
        const props = nutiProps.getSettingsOptions(nutiKey);
        if (props.visible && !props.visible(get(mapCapabilities))) {
            return null;
        }
        const option: Option = {
            key,
            title: SHORT_TITLES[key] ? lc(SHORT_TITLES[key]) : props.title,
            icon: props.icon,
            description: props.description,
            onLongPress: props.onLongPress,
            kind: 'switch',
            store: props.store
        };
        if (SEGMENTS[key]) {
            return { ...option, kind: 'segment', title: lc(key === 'routes_type' ? 'routes' : key), options: SEGMENTS[key] };
        }
        switch (props.settingsOptionsType) {
            case 'zoom':
                return { ...option, kind: 'zoom', store: withReset(props.store, -1) };
            case 'number':
                return {
                    ...option,
                    kind: 'slider',
                    min: props.min ?? 0,
                    max: props.max ?? 1,
                    step: props.step ?? 1,
                    format: PERCENT_KEYS.includes(key) ? percent : (props.step ?? 1) < 1 ? decimal : whole,
                    store: withReset(props.store, props.defaultValue)
                };
            default:
                return props.defaultValue === -1 ? { ...option, styleOwned: true, store: styleOwnedStore(nutiKey, props.store, props.fromNuti) } : option;
        }
    }

    const travelModes: Option['options'] = [
        { value: 'walk', title: lc('walk'), icon: 'mdi-walk' },
        { value: 'bike', title: lc('bicycle'), icon: 'mdi-bike' },
        { value: 'car', title: lc('car'), icon: 'mdi-car' },
        { value: 'auto', title: lc('auto'), icon: 'mdi-routes' }
    ];
    // a route fixes the mode while navigating, as on the map's own button
    const travelStore: OptionStore = {
        subscribe: travelMode.subscribe,
        set(mode) {
            if (!get(travelModeLocked)) {
                travelMode.set(mode);
                return;
            }
            const profile = get(activeTravelProfile);
            showSnack({ message: lc('travel_mode_locked', lc(profile === 'bicycle' ? 'bicycle' : profile === 'pedestrian' ? 'walk' : 'car')) });
        },
        update: (updater) => travelStore.set(updater(get(travelMode)))
    };

    // a post-process on the whole map for washed out screens: 1 leaves the style as it is
    function colorBoostOption(key: string, store: Writable<number>, icon: string, min: number, max: number): Option {
        return { key, kind: 'slider', title: lc(key), description: lc(`${key}_desc`), icon, store: withReset(store, 1), min, max, step: 0.05, format: decimal2 };
    }

    // not style parameters: the app's own switches, drawn as the others
    const appOptions: Record<string, () => Option | null> = {
        slopes: () => {
            const props = layerProps.getProps('showSlopePercentages');
            if (!props.visible(get(mapCapabilities))) {
                return null;
            }
            return { key: 'slopes', kind: 'switch', title: lc('slopes'), icon: props.icon, store: props.store, onLongPress: props.onLongPress };
        },
        items: () => ({ key: 'items', kind: 'switch', title: lc('items'), icon: 'mdi-map-marker-multiple-outline', store: showItemsLayer }),
        rotation: () => ({ key: 'rotation', kind: 'switch', title: lc('rotation'), icon: 'mdi-rotate-3d-variant', store: rotateEnabled }),
        pitch: () => ({ key: 'pitch', kind: 'switch', title: lc('pitch'), icon: 'mdi-rotate-orbit', store: pitchEnabled }),
        preload: () => ({ key: 'preload', kind: 'switch', title: lc('preload'), icon: 'mdi-map-clock', store: preloading }),
        items_show_km_shields: () => {
            const props = innerNutiProps.getProps('items_show_km_shields');
            return { key: 'items_show_km_shields', kind: 'switch', title: lc(SHORT_TITLES.items_show_km_shields), icon: props.icon, store: props.store };
        },
        color_boost_saturation: () => colorBoostOption('color_boost_saturation', colorBoostSaturation, 'mdi-palette', 0, 3),
        color_boost_contrast: () => colorBoostOption('color_boost_contrast', colorBoostContrast, 'mdi-contrast-box', 0.5, 2),
        travel_mode_choice: () => ({ key: 'travel_mode_choice', kind: 'segment', title: lc('map_options_travel'), icon: 'mdi-routes', store: travelStore, options: travelModes })
    };

    function resolveOption(key: string): Option | null {
        return appOptions[key]?.() ?? nutiOption(key);
    }

    // the options with children: the list grows when they turn on
    const contoursStore = nutiProps.getStore('contours');
    const routesStore = nutiProps.getStore('show_routes');
    const isOn = (key: string) => !!get(key === 'contours' ? contoursStore : routesStore);

    // how many thresholds the user set, for the accordion
    const zoomKeys = MAP_OPTION_PLACEMENT.filter((placement) => placement.group === ZOOM_GROUP).map((placement) => placement.key);
    const zoomStores = nutiProps
        .getKeys()
        .filter((key) => zoomKeys.includes(key))
        .map((key) => nutiProps.getStore(key));
    const zoomSetCount: Readable<number> = derived(zoomStores, (values) => values.filter((value) => value != null && value !== -1).length);
</script>

<script lang="ts">
    import { onMount, tick } from 'svelte';

    // the sheet goes under the home indicator: its view stops above it, so the list takes the inset back
    const bottomInset = __IOS__ ? (UIApplication.sharedApplication.keyWindow?.safeAreaInsets.bottom ?? 0) : 0;
    let { colorBackground, colorOnSurface, colorSurface } = $colors;
    $: ({ colorBackground, colorOnSurface, colorSurface } = $colors);
    let tabs = visibleTabs(resolveOption);
    let selectedTab: MapOptionTabId = tabs[0]?.id;
    let zoomOpen = false;
    // the keys whose description is open under their row
    let expanded = new Set<string>();
    let items = new ObservableArray<MapOptionItem<Option>>();
    let itemsTab: MapOptionTabId;
    let collectionView: NativeViewElementNode<CollectionView>;

    // the tab bar follows the scroll of the list, over it: it leaves the list's layout alone, the list keeps room for it at the top
    const BAR_SNAP_DURATION = 120;
    const bar = quickReturn(TAB_BAR_HEIGHT);
    let barHolder: NativeViewElementNode<GridLayout>;
    let barTranslation = 0;
    let snapFrame: number;
    let lastOffset: number;

    function moveBar(translation: number) {
        barTranslation = translation;
        const view = barHolder?.nativeView;
        if (view) {
            view.translateY = translation;
            // the part of the bar that would show over the grabber
            view.visibility = translation <= -TAB_BAR_HEIGHT ? 'hidden' : 'visible';
        }
    }

    function cancelSnap() {
        if (snapFrame) {
            cancelAnimationFrame(snapFrame);
            snapFrame = 0;
            bar.hold(barTranslation);
        }
    }

    function onListScroll(event: EventData & { scrollOffset: number; scrollSize: number; dy: number }) {
        cancelSnap();
        let delta: number;
        let atTop: boolean;
        if (__ANDROID__) {
            // the offset the list tells is an estimate that jumps with the rows of different heights: the pixels it scrolled are exact
            delta = event.dy / Utils.layout.getDisplayDensity();
            atTop = !collectionView?.nativeView?.nativeViewProtected?.canScrollVertically(-1);
        } else {
            const step = scrollStep(lastOffset, event.scrollOffset, event.scrollSize);
            lastOffset = step.position;
            delta = step.delta;
            atTop = step.position === 0;
        }
        moveBar(bar.update(delta, atTop));
    }

    // a bar left half way goes to the nearest of shown and gone, unless a new scroll takes it over
    function onListScrollEnd() {
        const from = barTranslation;
        const target = bar.settle();
        if (target === from) {
            return;
        }
        const start = Date.now();
        const step = () => {
            const progress = Math.min((Date.now() - start) / BAR_SNAP_DURATION, 1);
            moveBar(from + (target - from) * progress);
            snapFrame = progress < 1 ? requestAnimationFrame(step) : 0;
        };
        snapFrame = requestAnimationFrame(step);
    }

    // not in the element's typings
    onMount(() => {
        const list = collectionView?.nativeView;
        list?.on('scrollEnd', onListScrollEnd);
        return () => list?.off('scrollEnd', onListScrollEnd);
    });

    // the layout changes with the style, a parent option or the tab, not with a value: a slider drag leaves the list alone
    // eslint-disable-next-line no-unused-expressions
    $: ($styleParameterKeys, $mapCapabilities, $massifVariant, $contoursStore, $routesStore, selectedTab, zoomOpen, expanded, refresh());

    function refresh() {
        tabs = visibleTabs(resolveOption);
        if (!tabs.some((tab) => tab.id === selectedTab)) {
            selectedTab = tabs[0]?.id;
        }
        const newItems = tabItems(selectedTab, resolveOption, isOn, zoomOpen).map((item) => (item.type === 'row' ? { ...item, expanded: expanded.has(item.option.key) } : item));
        if (itemsTab === selectedTab) {
            // only the rows that changed: a parent option turning on adds its children, the list does not reload
            const { deleteCount, insert, start } = itemsChange(items['_array'], newItems);
            if (deleteCount || insert.length) {
                items.splice(start, deleteCount, ...insert);
            }
        } else {
            const tabChanged = itemsTab !== undefined;
            itemsTab = selectedTab;
            items = new ObservableArray(newItems);
            if (tabChanged) {
                // the list keeps the scroll of the previous tab; iOS puts the first row at the top edge, under the room of the bar
                const list = collectionView?.nativeView;
                list?.once('dataPopulated', () => (__IOS__ ? list.nativeViewProtected.setContentOffsetAnimated({ x: 0, y: 0 }, false) : list.scrollToIndex(0, false)));
                cancelSnap();
                bar.reset();
                lastOffset = undefined;
                moveBar(0);
            }
        }
    }

    function toggleInfo(key: string) {
        const next = new Set(expanded);
        if (!next.delete(key)) {
            next.add(key);
        }
        expanded = next;
        // the new row height: the list keeps the one it measured
        tick().then(() => collectionView?.nativeElement.refresh());
    }

    function itemTemplateSelector(item: MapOptionItem<Option>) {
        return item.type === 'row' ? item.option.kind : item.type;
    }
</script>

<gesturerootview class="bottomsheet" height={Math.round(screenHeightDips * 0.4)}>
    <collectionview
        bind:this={collectionView}
        id="collectionView"
        {itemTemplateSelector}
        {items}
        marginBottom={-bottomInset}
        paddingBottom={10 + (__ANDROID__ ? $windowInset.bottom : 0)}
        paddingTop={tabs.length > 1 ? TAB_BAR_HEIGHT : 0}
        on:scroll={onListScroll}>
        <Template key="sectionheader" let:item>
            <label class="sectionHeader" text={lc(item.title).toLocaleUpperCase()} />
        </Template>
        <Template key="tiles" let:item>
            <gridlayout columns="*,*,*" padding="0 8">
                <TileToggle col={0} option={item.options[0]} />
                <TileToggle col={1} option={item.options[1]} />
                <TileToggle col={2} option={item.options[2]} />
            </gridlayout>
        </Template>
        <Template key="switch" let:item>
            <SwitchRow
                description={item.option.description}
                expanded={item.expanded}
                icon={item.icon}
                onInfo={() => toggleInfo(item.option.key)}
                overridden={item.option.store.overridden}
                store={item.option.store}
                styleOwned={item.option.styleOwned}
                title={item.option.title} />
        </Template>
        <Template key="slider" let:item>
            <CardRow description={item.option.description} expanded={item.expanded} icon={item.icon} onInfo={() => toggleInfo(item.option.key)}>
                <StoreSlider
                    col={1}
                    format={item.option.format}
                    max={item.option.max}
                    min={item.option.min}
                    overridden={item.option.store.overridden}
                    padding="6 0 0 0"
                    step={item.option.step}
                    store={item.option.store}
                    title={item.option.title} />
            </CardRow>
        </Template>
        <Template key="segment" let:item>
            <CardRow description={item.option.description} expanded={item.expanded} icon={item.icon} onInfo={() => toggleInfo(item.option.key)}>
                <gridlayout col={1} padding="10 0" rows="auto,auto">
                    <label color={colorOnSurface} fontSize={16} marginBottom={6} text={item.option.title} />
                    <SegmentBar options={item.option.options} row={1} store={item.option.store} />
                </gridlayout>
            </CardRow>
        </Template>
        <Template key="zoom" let:item>
            <CardRow description={item.option.description} expanded={item.expanded} icon={item.icon} onInfo={() => toggleInfo(item.option.key)}>
                <label col={1} color={colorOnSurface} fontSize={16} paddingBottom={8} paddingTop={8} text={item.option.title} textWrap={true} verticalTextAlignment="center" />
                <ZoomStepper slot="trailing" col={3} store={item.option.store} />
            </CardRow>
        </Template>
        <Template key="accordion" let:item>
            <CardRow icon="mdi-magnify-plus-outline" on:tap={() => (zoomOpen = !zoomOpen)}>
                <label col={1} color={colorOnSurface} fontSize={16} paddingBottom={8} paddingTop={8} text={lc(item.title)} verticalTextAlignment="center" />
                <svelte:fragment slot="trailing">
                    <!-- a store read in a template slot would not follow its changes -->
                    <StoreValue store={zoomSetCount} let:value>
                        <label col={3} color={colorOnSurface} verticalTextAlignment="center">
                            <span fontSize={13} text={value ? lc('map_options_zoom_set', value) : lc('style_option_default')} />
                            <span fontFamily={$fonts.mdi} fontSize={20} text={item.open ? ' mdi-chevron-up' : ' mdi-chevron-down'} />
                        </label>
                    </StoreValue>
                </svelte:fragment>
            </CardRow>
        </Template>
    </collectionview>
    {#if tabs.length > 1}
        <gridlayout bind:this={barHolder} backgroundColor={__IOS__ ? colorBackground : colorSurface} height={TAB_BAR_HEIGHT} verticalAlignment="top">
            <TabBar onSelect={(id) => (selectedTab = tabs.find((tab) => tab.id === id)?.id)} selected={selectedTab} tabs={tabs.map((tab) => ({ ...tab, title: lc(tab.title) }))} />
        </gridlayout>
    {/if}
</gesturerootview>
