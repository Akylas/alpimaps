<script context="module" lang="ts">
    import type { CollectionView } from '@nativescript-community/ui-collectionview';
    import { Template } from '@nativescript-community/svelte-native/components';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { ObservableArray } from '@nativescript/core';
    import { tick } from 'svelte';
    import { type Readable, type Writable, derived, get } from 'svelte/store';
    import StoreValue from '~/components/common/StoreValue.svelte';
    import SegmentBar from '~/components/common/SegmentBar.svelte';
    import SettingsSheet from '~/components/ui/SettingsSheet.svelte';
    import { classes } from '~/components/ui/classes';
    import { sheetListPadding } from '~/components/ui/metrics';
    import { sheetRowClass } from '~/components/ui/sections';
    import StoreToggles from '~/components/ui/StoreToggles.svelte';
    import ZoomStepper from '~/components/common/ZoomStepper.svelte';
    import { MAP_OPTION_PLACEMENT, type MapOptionBase, type MapOptionItem, type MapOptionTabId, ZOOM_GROUP, itemsChange, tabItems, visibleTabs } from '~/components/map/mapOptionRows';
    import StoreSegment from '~/components/settings/StoreSegment.svelte';
    import StoreSlider from '~/components/settings/StoreSlider.svelte';
    import StoreSwitch from '~/components/settings/StoreSwitch.svelte';
    import { lc } from '~/helpers/locale';
    import { mapCapabilities } from '~/mapModules/CustomLayersModule';
    import {
        colorBoostContrast,
        colorBoostSaturation,
        innerNutiProps,
        layerProps,
        mapFollowsDarkMode,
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
    import { fonts, windowInset } from '~/variables';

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
        options?: { value: string | number; title: string; icon?: string; image?: string }[];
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
        { value: 'walk', title: lc('walk'), icon: 'ph-person-simple-walk', image: 'res://ph_person_simple_walk' },
        { value: 'bike', title: lc('bicycle'), icon: 'ph-bicycle', image: 'res://ph_bicycle' },
        { value: 'car', title: lc('car'), icon: 'ph-car', image: 'res://ph_car' },
        { value: 'auto', title: lc('auto'), icon: 'ph-path', image: 'res://ph_path' }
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
        dark_map: () => ({ key: 'dark_map', kind: 'switch', title: lc('dark_map'), description: lc('dark_map_desc'), icon: 'mdi-theme-light-dark', store: mapFollowsDarkMode }),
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
    let tabs = visibleTabs(resolveOption);
    let selectedTab: MapOptionTabId = tabs[0]?.id;
    let zoomOpen = false;
    // the keys whose description is open under their row
    let expanded = new Set<string>();
    let items = new ObservableArray<MapOptionItem<Option>>();
    let itemsTab: MapOptionTabId;
    let collectionView: NativeViewElementNode<CollectionView>;

    // the layout changes with the style, a parent option or the tab, not with a value: a slider drag leaves the list alone
    // eslint-disable-next-line no-unused-expressions
    $: ($styleParameterKeys, $mapCapabilities, $massifVariant, $contoursStore, $routesStore, selectedTab, zoomOpen, expanded, refresh());

    function refresh() {
        // the same tabs stay the same array: the strip and the sheet are not touched by a row that opens
        const visible = visibleTabs(resolveOption);
        if (visible.map((tab) => tab.id).join() !== tabs.map((tab) => tab.id).join()) {
            tabs = visible;
        }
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
            }
        }
    }

    function toggleInfo(key: string) {
        const next = new Set(expanded);
        if (!next.delete(key)) {
            next.add(key);
        }
        expanded = next;
        if (__IOS__) {
            // the cell is measured while it is rebound, before its description is drawn: measure it again once the update is through
            tick().then(() => collectionView?.nativeView.refreshVisibleItems());
        }
    }

    function itemTemplateSelector(item: MapOptionItem<Option>) {
        return item.type === 'row' ? item.option.kind : item.type;
    }
</script>

<SettingsSheet
    let:scrollBar
    onSelect={(id) => (selectedTab = tabs.find((tab) => tab.id === id)?.id)}
    selected={selectedTab}
    tabs={tabs.length > 1 ? tabs.map((tab) => ({ ...tab, title: lc(tab.title) })) : null}
>
    <collectionview bind:this={collectionView} id="collectionView" autoReloadItemOnLayout={true} {itemTemplateSelector} {items} use:scrollBar paddingBottom={sheetListPadding($windowInset.bottom)}>
        <Template key="sectionheader" let:item>
            <label class="ui-sheet-label" text={lc(item.title)} />
        </Template>
        <Template key="tiles" let:item>
            <StoreToggles compact options={item.options} />
        </Template>
        <Template key="switch" let:item>
            <StoreSwitch
                class={sheetRowClass(item.position)}
                description={item.expanded ? item.option.description : null}
                icon={item.icon}
                onInfo={item.option.description ? () => toggleInfo(item.option.key) : null}
                overridden={item.option.store.overridden}
                rowTap
                store={item.option.store}
                styleOwned={item.option.styleOwned}
                title={item.option.title}
            />
        </Template>
        <Template key="slider" let:item>
            <StoreSlider
                class={sheetRowClass(item.position)}
                description={item.expanded ? item.option.description : null}
                format={item.option.format}
                icon={item.icon}
                max={item.option.max}
                min={item.option.min}
                onInfo={item.option.description ? () => toggleInfo(item.option.key) : null}
                overridden={item.option.store.overridden}
                step={item.option.step}
                store={item.option.store}
                title={item.option.title}
            />
        </Template>
        <Template key="segment" let:item>
            {#if item.option.options[0]?.icon}
                <!-- a choice of icons (travel mode): the bar in a card of its own, under its section label -->
                <SegmentBar options={item.option.options} store={item.option.store} />
            {:else}
                <StoreSegment
                    class={sheetRowClass(item.position)}
                    description={item.expanded ? item.option.description : null}
                    icon={item.icon}
                    onInfo={item.option.description ? () => toggleInfo(item.option.key) : null}
                    options={item.option.options}
                    store={item.option.store}
                    title={item.option.title}
                />
            {/if}
        </Template>
        <Template key="zoom" let:item>
            <gridlayout class={classes('ui-srow', sheetRowClass(item.position))} columns="auto,*,auto" rows="auto,auto">
                <label class="ui-row-icon" fontFamily={$fonts.ph} text={item.icon ?? ''} visibility={item.icon ? 'visible' : 'collapse'} />
                <label class="ui-srow-title" col={1} verticalTextAlignment="center" on:tap={() => item.option.description && toggleInfo(item.option.key)}>
                    <span text={item.option.title} />
                    <span class="ui-srow-info" fontFamily={$fonts.ph} text={item.option.description ? ' ph-info' : ''} />
                </label>
                <ZoomStepper col={2} marginLeft={10} store={item.option.store} />
                <label
                    class="ui-srow-description"
                    col={1}
                    colSpan={2}
                    row={1}
                    text={item.expanded ? (item.option.description ?? '') : ''}
                    textWrap={true}
                    visibility={item.expanded && item.option.description ? 'visible' : 'collapse'}
                />
            </gridlayout>
        </Template>
        <Template key="accordion" let:item>
            <!-- a section of the directions settings popover: icon, title, how many are set, a caret; open, its rows follow -->
            <gridlayout class={classes('ui-pmenu-section', item.open && 'open', sheetRowClass(item.position))} columns="auto,*,auto,auto" on:tap={() => (zoomOpen = !zoomOpen)}>
                <label class="ui-pmenu-section-icon" fontFamily={$fonts.ph} text="ph-magnifying-glass-plus" verticalAlignment="middle" />
                <label class="ui-pmenu-section-title" col={1} lineBreak="end" maxLines={1} text={lc(item.title)} verticalAlignment="middle" />
                <!-- a store read in a template slot would not follow its changes -->
                <StoreValue store={zoomSetCount} let:value>
                    <label class={value ? 'ui-pmenu-section-count changed' : 'ui-pmenu-section-count'} col={2} text={value ? lc('map_options_zoom_set', value) : lc('style_option_default')} verticalAlignment="middle" />
                </StoreValue>
                <label class="ui-pmenu-section-caret" col={3} fontFamily={$fonts.ph} text={item.open ? 'ph-caret-up' : 'ph-caret-down'} verticalAlignment="middle" />
            </gridlayout>
        </Template>
    </collectionview>
</SettingsSheet>
