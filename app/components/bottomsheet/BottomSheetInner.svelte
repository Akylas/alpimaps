<script lang="ts">
    import { isEInk } from '~/helpers/theme';
    import { lc } from '@nativescript-community/l';
    import { createNativeAttributedString } from '@nativescript-community/text';
    import { Canvas, CanvasView, LayoutAlignment, Paint, StaticLayout, Style } from '@nativescript-community/ui-canvas';
    import type { MassifSource } from '@nativescript-community/ui-massifmaps/api';
    import type { MapPos } from '~/utils/geo';
    import type { Entry } from '@nativescript-community/ui-chart/data/Entry';
    import { Highlight } from '@nativescript-community/ui-chart/highlight/Highlight';
    import { SwipeMenu } from '@nativescript-community/ui-collectionview-swipemenu';
    import { showSettingsSheet } from '~/components/ui/sheetOptions';
    import { HorizontalPosition, VerticalPosition } from '@nativescript-community/ui-popover';
    import { Application, ApplicationSettings, Color, Utils, View } from '@nativescript/core';
    import { debounce } from '@nativescript/core/utils';
    import type { Point } from 'geojson';
    import { onDestroy, onMount, tick } from 'svelte';
    import { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { Writable, get } from 'svelte/store';
    import { type HeaderCollapse, collapseAt, planCollapse } from '~/components/bottomsheet/bottomSheetCollapse';
    import ItemSheetHeader from '~/components/bottomsheet/ItemSheetHeader.svelte';
    import RouteStatTiles from '~/components/bottomsheet/RouteStatTiles.svelte';
    import Button from '~/components/ui/Button.svelte';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import Surface from '~/components/ui/Surface.svelte';
    import { showRoutePage } from '~/routeFeatures/page/index';
    import { beginNavigation } from '~/routeFeatures/ride/start';
    import { navigationService } from '~/services/NavigationService';
    import { isNavigating, navigationProgress } from '~/stores/navigationStore';
    import { formatDistance } from '~/helpers/formatter';
    import { formatter } from '~/mapModules/ItemFormatter';
    import { getMapContext } from '~/mapModules/MapModule';
    import {
        openItemInOpenStreetMap,
        openItemWeather,
        openItemWeatherAlternate,
        openItemWikipedia,
        getItemMenuHeader,
        type ItemMenuAction,
        getSharePage,
        searchItemOnWeb,
        shareItem,
        shareItemPosition,
        showItemAstronomy,
        showItemInformation
    } from '~/mapModules/itemActions';
    import { itemActionGroup, sortItemActions } from '~/mapModules/itemActionOrder';
    import { type MapItemAction, featureClaimsItem, featureItemActions, featureKeptBuiltInActions, featureLeadingActions } from '~/mapModules/mapFeatures';
    import type { Item, RouteInstruction } from '~/models/Item';
    import { networkService } from '~/services/NetworkService';
    import { packageService } from '~/services/PackageService';
    import { showError } from '@shared/utils/showError';
    import { RouteProgress, computeRouteProgress, isLocationOnRoute, isNavigableRoute } from '~/utils/navigation';
    import { navigate } from '@shared/utils/svelte/ui';
    import { showSnack } from '@shared/utils/ui';
    import { surfaceColors } from '~/utils/routing';
    import { hideLoading, openURL, showActionMenu, showLoading, showPopoverMenu, showSlidersPopover, showToolTip } from '~/utils/ui/index.common';
    import { colors, fontScaleMaxed, fonts } from '~/variables';
    import IconButton from '../common/IconButton.svelte';
    import { compareArrays } from '~/utils/utils';
    import {
        ALERT_OPTION_MAX_HEIGHT,
        DEFAULT_ELEVATION_PROFILE_ASCENTS_DIP_TOLERANCE,
        DEFAULT_ELEVATION_PROFILE_ASCENTS_MIN_GAIN,
        DEFAULT_ELEVATION_PROFILE_FILTER_STEP,
        DEFAULT_ELEVATION_PROFILE_GRADE_BASELINE,
        DEFAULT_ELEVATION_PROFILE_GRADE_MIN_SECTION,
        DEFAULT_ELEVATION_PROFILE_SMOOTH_WINDOW,
        SETTINGS_ELEVATION_PROFILE_ASCENTS_DIP_TOLERANCE,
        SETTINGS_ELEVATION_PROFILE_ASCENTS_MIN_GAIN,
        SETTINGS_ELEVATION_PROFILE_GRADE_BASELINE,
        SETTINGS_ELEVATION_PROFILE_GRADE_MIN_SECTION
    } from '~/utils/constants';
    import { chartShowWaypoints, itemLock, showAscents, showGradeColors } from '~/stores/mapStore';
    import { elevationProfileFilterStep, elevationProfileSmoothWindow } from '~/routeFeatures/profile/settings';
    import { type RouteSheetCardLayout, lazyComponents, liveRouteFeatures, routeFeatures, routeSheetCards } from '~/routeFeatures/registry';
    import { screenWidthDips } from '~/variables';

    $: ({ colorError, colorOnError, colorOnPrimary, colorPrimary } = $colors);
    const WEB_HEIGHT = 400;
    // the title block: the grabber, the title and its line (the sheet's top is the grabber's 8 over a 22 padding)
    const INFOVIEW_HEIGHT = 76;
    // the route header's stat tiles, under its title block: 4 of air over and under the 44 high tiles
    const ROUTE_TILES_HEIGHT = 52;
    const ROUTE_TITLE_HEIGHT = 76;
    // what is left of the header at the top of the sheet once it has faded: the grabber's room
    const COLLAPSED_TOP = 20;
    // the clip of the swipe menu around the header, which draws nothing of its own
    const CARD_RADIUS = 20;
    const CARD_MARGIN = 6;
    /** the space above each card after the first, part of its row so the steps stay exact */
    const CARD_GAP = 4;
    // the actions row: a filled main button and a tonal one with their label, then round icon buttons
    const ACTION_BUTTON_HEIGHT = 40;
    const ACTION_BUTTON_GAP = 8;
    const ACTION_ROW_PADDING = 16;
    const ACTION_LABEL_PADDING = 16;
    // the glyph of a labelled button and the space after it
    const ACTION_ICON_WIDTH = 22;
    const ACTION_ROUND_GAP = 4;
    // the round buttons of Android are wider than high, as drawn (keep in step with `.info-action`)
    const ACTION_ROUND_WIDTH = __ANDROID__ ? 48 : 40;
    // the buttons' 6 over and under
    const ACTIONS_HEIGHT = ACTION_BUTTON_HEIGHT + 12;
    const OVERFLOW_ID = '__overflow';
    // the words of the labelled buttons; the others fall back on their own label, then their tooltip
    const ACTION_LABELS: Record<string, () => string> = {
        information: () => lc('information'),
        plan: () => lc('plan'),
        navigate: () => lc('start'),
        edit: () => lc('edit'),
        add_waypoint: () => lc('add_waypoint'),
        remove_waypoint: () => lc('remove_waypoint')
    };
    function actionLabel(action: { id: string; label?: string; tooltip?: string }) {
        return action.label ?? ACTION_LABELS[action.id]?.() ?? action.tooltip;
    }
    // the label as the buttons draw it (16, semibold), measured: the words are not as wide as a letter count says
    const labelPaint = new Paint();
    labelPaint.setTextSize(16);
    labelPaint.setFontWeight('600');
    // the button's width: its padding, its icon and the space after it, and the label's text
    function labelledWidth(action: { id: string; label?: string; tooltip?: string }, scale: number) {
        return ACTION_LABEL_PADDING * 2 + ACTION_ICON_WIDTH + Math.ceil(labelPaint.measureText(actionLabel(action)) * scale);
    }
    function layoutActions(actions: typeof itemActions, mainId: string, width: number, scale: number) {
        const main = actions.find((action) => action.id === mainId);
        // a route's is its page, a place's its address or information
        let tonal = actions.find((action) => action.id === 'plan') ?? actions.find((action) => action.id === 'address') ?? actions.find((action) => action.id === 'information');
        // the last button's gap hangs over the padding
        const room = width - ACTION_ROW_PADDING * 2;
        const slot = ACTION_ROUND_WIDTH + ACTION_ROUND_GAP;
        const labelledTotal = (candidates: typeof actions) => candidates.reduce((total, action) => total + labelledWidth(action, scale) + ACTION_BUTTON_GAP, 0);
        // too narrow for both words and the "…": the tonal one goes round
        if (tonal && labelledTotal([main, tonal].filter((action) => !!action)) + slot - ACTION_ROUND_GAP > room) {
            tonal = undefined;
        }
        const labelled = [main, tonal].filter((action) => !!action);
        const used = labelledTotal(labelled);
        const rest = actions.filter((action) => !labelled.includes(action));
        if (used + rest.length * slot - ACTION_ROUND_GAP <= room) {
            return { labelled, round: rest, overflow: [] };
        }
        // the last slot is the "…"
        const count = Math.max(0, Math.floor((room - used + ACTION_ROUND_GAP) / slot) - 1);
        return { labelled, round: rest.slice(0, count), overflow: rest.slice(count) };
    }
    // the title row grows with the lines of a long title, the title block reports what it takes
    function titleRowHeight(it: Item, reported: number) {
        return Math.max(it?.route ? ROUTE_TITLE_HEIGHT : INFOVIEW_HEIGHT, reported);
    }
    function headerHeight(it: Item, reported: number) {
        return titleRowHeight(it, reported) + (it?.route ? ROUTE_TILES_HEIGHT : 0);
    }

    const mapContext = getMapContext();
    // looked up on use: the items module registers after this component is created
    const getItemsModule = () => mapContext.mapModule('items');
    const highlightPaint = new Paint();
    highlightPaint.setColor('#aaa');
    // highlightPaint.setTextAlign(Align.CENTER);
    highlightPaint.setStrokeWidth(1);
    highlightPaint.setTextSize(12);

    export let item: Item;

    // the cards the route features contribute, and the refs of the mounted ones: a card may take part in the
    // sheet's reload and highlight, see RouteSheetCard
    let cards: RouteSheetCardLayout[] = [];
    const cardRefs: Record<string, any> = {};
    let positionCardShown = false;
    // the components load the first time a card has a height
    const cardComponents = lazyComponents();
    let chartLoadHighlightData = null;
    let infoView: ItemSheetHeader;
    let swipemenu: NativeViewElementNode<SwipeMenu>;
    let content: NativeViewElementNode<View>;
    let collapse: HeaderCollapse = null;
    // const webViewSrc: string = null;
    // let showListView = false;
    // $: showListView = listViewAvailable && listViewVisible;
    let itemIsRoute = false;
    let itemIsTileRoute = false;
    let itemIsEditingItem = false;
    let itemCanBeEdited = false;
    let itemCanBeAdded = false;
    let itemCanQueryProfile = false;
    let itemCanQueryStats = false;
    let currentLocation: MapPos = null;

    onMount(() => {
        updateSteps();
    });

    mapContext.onMapReady(() => {
        // updateSteps();
        mapContext.mapModule('userLocation').on('location', onNewLocation);
    });
    onDestroy(() => {
        mapContext.mapModule('userLocation').off('location', onNewLocation);
    });

    let dataToUpdateOnItemSelect = null;

    mapContext.onVectorTileElementClicked((data) => {
        const { featureData, position } = data;
        if (featureData?.route) {
            if (item && item.id && featureData.id === item.id) {
                updateRouteItemWithPosition(item, position, false);
            } else {
                dataToUpdateOnItemSelect = { id: featureData.id, position };
            }
        }
    });

    // the route the position was last put on: a route just selected gets the cursor, not its card
    let positionedItem: Item = null;
    $: {
        // during navigation the service already computed all of this, see highlightChartFromProgress
        if (itemIsRoute && currentLocation && !$isNavigating) {
            const fresh = item !== positionedItem;
            positionedItem = item;
            updateRouteItemWithPosition(item, currentLocation, true, true, undefined, !fresh);
        }
    }
    // $: {
    //     if (item) {
    //         console.log('selected item ', item.id, item.properties?.address, item.geometry);
    //     }
    // }
    // $: {
    //     const props = item && item.properties;
    //     if (props) {
    //         let name = props.name;
    //         if (props.wikipedia) {
    //             name = props.wikipedia.split(':')[1];
    //         }
    //         if (item.address) {
    //             name += ' ' + item.address.county;
    //         }
    //         const url = `https://duckduckgo.com/?kae=d&ks=s&ko=-2&kaj=m&k1=-1&q=${encodeURIComponent(name).toLowerCase().replace('/s+/g', '+')}`;
    //         webViewSrc = url;
    //     } else {
    //         webViewSrc = null;
    //     }
    // }

    // a card still loading gets the highlight once it is bound
    $: if (chartLoadHighlightData && Object.values(cardRefs).some((ref) => ref?.highlightPathIndex)) {
        const { card, highlight, ...params } = chartLoadHighlightData;
        chartLoadHighlightData = null;
        try {
            highlightCards(params, highlight, card);
        } catch (error) {
            console.error(error, error.stack);
        }
    }

    function highlightCards(
        params: { onPathIndex: number; remainingDistance: number; remainingDistanceToStep: number; remainingTime: number; dplus?: number; dmin?: number },
        highlight?: Highlight<Entry>,
        card = true
    ) {
        const handlers = Object.values(cardRefs).filter((ref) => ref?.highlightPathIndex);
        if (handlers.length) {
            handlers.forEach((ref) => ref.highlightPathIndex(params, highlight, false, card));
        } else {
            // the card must be loading
            chartLoadHighlightData = { ...params, highlight, card };
        }
    }
    function reloadCards() {
        cards.forEach((layout) => layout.height > 0 && cardRefs[layout.id]?.reload?.());
    }

    function updateSelectedItem(item) {
        try {
            // DEV_LOG && console.log('updateSelectedItem', !!item, Date.now());
            if (item) {
                swipemenu?.nativeView?.close('right', 0);
                itemIsRoute = !!item?.route;
                // a waymarked route of the routes tiles: there is nothing to plan until it is saved
                itemIsTileRoute = itemIsRoute && !item.id && (!!item.route.osmid || item.properties?.layer === 'route' || item.properties?.layer === 'routes');
                itemIsEditingItem = !!item?.properties.editingId && item?.properties.editingId === mapContext.getEditingItem()?.id;
                itemCanBeEdited = !!item && !!item.id && !itemIsEditingItem;
                itemCanBeAdded = !!item && ((!item.id && !item.route?.osmid) || !!itemIsEditingItem);
                itemCanQueryProfile = itemIsRoute && !!item?.id;
                itemCanQueryStats = itemIsRoute && !!item?.id;
                updateSteps();
                reloadCards();
                if (currentLocation) {
                    // DEV_LOG && console.log('currentLocation', 'updateRouteItemWithPosition');
                    // a route just selected: the cursor, not its card
                    updateRouteItemWithPosition(item, currentLocation, true, true, undefined, false);
                } else if (dataToUpdateOnItemSelect && item && dataToUpdateOnItemSelect.id === item.id) {
                    updateRouteItemWithPosition(item, dataToUpdateOnItemSelect.position, false, true, undefined, false);
                }
                dataToUpdateOnItemSelect = null;
            } else {
                navigationInstructions = null;
                positionedItem = null;
            }
        } catch (err) {
            console.error('item changed', !!err, err, err.stack);
        }
    }
    $: updateSelectedItem(item);
    // a feature switched, or one whose card height moved. After the item's own update: the statements run in order
    $: if ($liveRouteFeatures) {
        updateSteps();
    }
    $: cards.forEach((layout) => layout.card.watch?.({ item, shown: layout.height > 0 && stepIndex >= cardStepIndex(layout.id) }));
    // only a saved route: a computed one has to be added first
    $: itemCanBeNavigated = !$isNavigating && !!item?.id && navigationService.canNavigate(item);
    // a track we could navigate if it had maneuvers, ie an imported gpx
    $: itemNeedsInstructions = !$isNavigating && !!item && isNavigableRoute(item) && !item.instructions?.length;

    // the built-in actions run through `actionHandlers`, a feature's own through its `onTap`
    interface SheetAction extends Partial<MapItemAction> {
        id: string;
        text: string;
        when: boolean;
        label?: string;
    }
    // kept out of the reactive statement below: referencing them there makes the linter trace into
    // functions that assign `item`, which would be a loop
    const actionHandlers: Record<string, { tap: (event?) => void; long?: (event?) => void }> = {
        information: { tap: () => showItemInformation(item), long: () => openItemInOpenStreetMap(item) },
        plan: { tap: () => showRoutePage(item) },
        save: { tap: () => saveItem() },
        navigate: { tap: () => startNavigation(), long: () => startNavigation(true) },
        instructions: { tap: () => getTrackInstructions() },
        profile: { tap: () => getProfile(), long: (event) => showElevationProfileSettings(event) },
        stats: { tap: () => getStats() },
        hide: { tap: () => hideItem() },
        edit: { tap: () => startEditingItem() },
        web: { tap: () => searchItemOnWeb(item), long: () => searchItemOnWeb(item, false) },
        wikipedia: { tap: () => openItemWikipedia(item) },
        weather: { tap: () => openItemWeather(item), long: () => openItemWeatherAlternate(item) },
        astronomy: { tap: () => showItemAstronomy(item) },
        compass: { tap: () => openCompass() },
        address: { tap: () => getItemAddress() },
        share: { tap: (event) => shareItem(item, event.object) }
    };

    $: featureActions = featureItemActions(item);
    let builtInActions: SheetAction[];
    $: builtInActions = [
        { id: 'information', when: !!item && !itemIsRoute, text: 'mdi-information-outline', tooltip: lc('information') },
        { id: 'plan', when: itemIsRoute && !itemIsTileRoute, text: 'mdi-calendar-clock', tooltip: lc('plan') },
        {
            id: 'save',
            when: itemCanBeAdded,
            text: itemIsEditingItem ? 'mdi-content-save-outline' : 'mdi-map-plus',
            label: itemIsEditingItem ? lc('save') : lc('add'),
            tooltip: itemIsEditingItem ? lc('save') : lc('add')
        },
        { id: 'navigate', when: itemCanBeNavigated, text: 'mdi-navigation', tooltip: lc('start_navigation') },
        { id: 'instructions', when: itemNeedsInstructions, text: 'mdi-sign-direction', tooltip: lc('get_directions_for_track') },
        { id: 'profile', when: itemIsRoute && itemCanQueryProfile, text: 'mdi-chart-areaspline', tooltip: lc('elevation_profile') },
        { id: 'stats', when: itemIsRoute && itemCanQueryStats, text: 'mdi-chart-bar-stacked', tooltip: lc('road_stats') },
        { id: 'hide', when: !!item?.id && itemIsRoute, text: 'mdi-eye-off', tooltip: lc('hide') },
        { id: 'edit', when: itemCanBeEdited, text: 'mdi-pencil', tooltip: lc('edit') },
        { id: 'web', when: !!item && (!itemIsRoute || (!!item.properties?.name && item.properties.hasRealName !== false)), text: 'ph-globe-hemisphere-west', tooltip: lc('search_web') },
        { id: 'wikipedia', when: !itemIsRoute && !!item?.properties?.name, text: 'ph-book-open-text', tooltip: lc('wikipedia') },
        { id: 'weather', when: networkService.canCheckWeather && !itemIsRoute, text: 'mdi-weather-partly-cloudy', tooltip: lc('weather') },
        { id: 'astronomy', when: !itemIsRoute, text: 'mdi-weather-night', tooltip: lc('astronomy') },
        { id: 'compass', when: !itemIsRoute || !item?.id || !!currentLocation, text: 'ph-compass', tooltip: lc('compass') },
        { id: 'address', when: !!item && !itemIsRoute && !item.properties?.address, text: 'mdi-home-search-outline', label: lc('address'), tooltip: lc('get_address') },
        { id: 'share', when: true, text: 'mdi-share-variant', tooltip: lc('share') }
    ];
    // an item a feature claims (a journey drawn from the itineraries sheet is not a place): only the feature's actions apply, and the built-in ones it keeps
    $: itemActions = sortItemActions(
        [...builtInActions.filter((action) => action.when && (!featureClaimsItem(item) || featureKeptBuiltInActions(item).includes(action.id))), ...featureActions.map((action) => ({ ...action, when: true }))],
        // the order is in itemActionOrder.ts
        featureLeadingActions(item)
    );
    // what the filled button does for this item: save while editing, start a route, add a point to the route being planned, add a new place, else edit
    $: mainActionId = getMainActionId(itemIsEditingItem, itemCanBeNavigated, itemCanBeAdded, itemCanBeEdited, featureActions);
    function getMainActionId(isEditing: boolean, canNavigate: boolean, canAdd: boolean, canEdit: boolean, actions: { id: string; main?: boolean }[]) {
        switch (true) {
            case isEditing:
                return 'save';
            // a waypoint of the route being planned: its own sheet action, not the save or navigate of a place
            case actions.some((action) => action.id === 'remove_waypoint'):
                return 'remove_waypoint';
            case canNavigate:
                return 'navigate';
            case actions.some((action) => action.id === 'add_waypoint'):
                return 'add_waypoint';
            case canAdd:
                return 'save';
            case canEdit:
                return 'edit';
            default:
                return actions.find((action) => action.main)?.id ?? null;
        }
    }
    $: labelScale = Math.min($fontScaleMaxed, 1.3);
    $: ({ labelled: labelledActions, overflow: overflowActions, round: roundActions } = layoutActions(itemActions, mainActionId, sheetWidth, labelScale));
    $: roundButtons = overflowActions.length ? [...roundActions, { id: OVERFLOW_ID, text: 'mdi-dots-horizontal', tooltip: lc('more') }] : roundActions;

    function runAction(action, event) {
        if (action.id === OVERFLOW_ID) {
            return showOverflowActions(event);
        }
        return (action['onTap'] ?? actionHandlers[action.id]?.tap)?.(event);
    }
    function longPressAction(action, event) {
        const handler = action['onLongPress'] ?? actionHandlers[action.id]?.long;
        return handler ? handler(event) : showToolTip(action.tooltip);
    }
    async function showActionsPopover(actions: typeof itemActions, event, bigActions: number, position?: { vertPos?: VerticalPosition; horizPos?: HorizontalPosition; point?: { x: number; y: number } }) {
        try {
            // the share action opens its own formats in place, which run themselves
            const picked = await showActionMenu(
                {
                    ...getItemMenuHeader(item),
                    bigActions,
                    actions: actions.map<ItemMenuAction>((action) => ({
                        id: action.id,
                        name: action.tooltip,
                        icon: action.text,
                        order: action.order,
                        group: itemActionGroup(action),
                        ...(action.id === 'share' ? { page: getSharePage(item) } : { run: () => runAction(action, event) })
                    }))
                },
                { anchor: event.object, ...position }
            );
            await picked?.run?.();
        } catch (error) {
            showError(error);
        }
    }
    function showOverflowActions(event) {
        return showActionsPopover(overflowActions, event, 0, { vertPos: VerticalPosition.ABOVE, horizPos: HorizontalPosition.ALIGN_RIGHT });
    }
    // the Mac right-click menu on the map: every action of the item it just selected
    export async function showActionsMenu(anchor: View, point: { x: number; y: number }) {
        await tick();
        if (itemActions.length) {
            return showActionsPopover(itemActions, { object: anchor }, 3, { point });
        }
    }
    // while navigating the elevation chart follows the service instead of walking the polyline a second time per fix
    $: if ($isNavigating && $navigationProgress && positionCardShown) {
        highlightChartFromProgress($navigationProgress);
    }

    function updateRouteItemWithPosition(routeItem: Item, location: MapPos, updateNavigationInstruction = true, updateGraph = true, highlight?: Highlight<Entry>, card = true) {
        // DEV_LOG && console.log('updateRouteItemWithPosition', !!routeItem?.route, JSON.stringify(location), updateNavigationInstruction, updateGraph, !JSON.stringify(!highlight));
        try {
            // ignore routes from osm
            if (isNavigableRoute(routeItem)) {
                const profile = routeItem.profile;
                const positions = packageService.getRouteItemPoses(routeItem);
                // DEV_LOG && console.log('updateRouteItemWithPosition', JSON.stringify(location), JSON.stringify(positions));
                const onPathIndex = isLocationOnRoute(location, positions);
                const computeInstruction = !highlight && !!routeItem.instructions && updateNavigationInstruction;
                let progress: RouteProgress = { onPathIndex };
                if (onPathIndex !== -1 && (positionCardShown || highlight || (routeItem.instructions && updateNavigationInstruction))) {
                    progress = computeRouteProgress({
                        item: routeItem,
                        location,
                        positions,
                        onPathIndex,
                        computeRemaining: true,
                        computeInstruction
                    });
                    if (computeInstruction) {
                        navigationInstructions = progress.instruction
                            ? {
                                  instruction: progress.instruction,
                                  remainingDistance: progress.remainingDistance,
                                  distanceToNextInstruction: progress.distanceToNextInstruction,
                                  remainingTime: progress.remainingTime
                              }
                            : null;
                        // DEV_LOG && console.log('navigationInstructions', JSON.stringify(navigationInstructions));
                    }
                } else {
                    navigationInstructions = null;
                }

                if (updateGraph && positionCardShown) {
                    const { remainingDistance, remainingDistanceToStep, remainingTime } = progress;
                    highlightCards({ onPathIndex, remainingDistance, remainingDistanceToStep, remainingTime, dplus: profile?.dplus, dmin: profile?.dmin }, highlight, card);
                }
            } else if (updateNavigationInstruction) {
                navigationInstructions = null;
            }
        } catch (error) {
            console.error(error, error.stack);
        }
    }

    function highlightChartFromProgress(progress: RouteProgress) {
        const profile = item?.profile;
        const params = {
            onPathIndex: progress.onPathIndex,
            remainingDistance: progress.remainingDistance,
            remainingDistanceToStep: progress.remainingDistanceToStep,
            remainingTime: progress.remainingTime,
            dplus: profile?.dplus,
            dmin: profile?.dmin
        };
        highlightCards(params);
    }

    function onNewLocation(e: any) {
        currentLocation = e.data;
        // console.log('onNewLocation', currentLocation);
    }

    function closeSwipeMenu(animated = true) {
        swipemenu?.nativeView?.close(undefined, animated ? undefined : 0);
    }
    function zoomToItem() {
        closeSwipeMenu();
        mapContext.zoomToItem({ item, forceZoomOut: true, minZoom: 15 });
    }
    // let webViewHeight = 0;
    // let listViewAvailable = false;
    // const listViewVisible = false;
    /** the sheet's width, landscape is narrower than the screen */
    export let sheetWidth = screenWidthDips;
    export let innerWidth = null;
    export let innerHorizontalAlignment = null;
    export let steps;
    /** the room under the last card for the home indicator or the gesture bar: the sheet reaches the screen edge and its steps include it */
    export let bottomInset = 0;
    /** the sheet's current step */
    export let stepIndex = 0;
    export let navigationInstructions: {
        remainingDistance: number;
        remainingTime: number;
        distanceToNextInstruction: number;
        instruction: RouteInstruction;
    };

    async function getTrackInstructions() {
        try {
            updatingItem = true;
            const instructions = await packageService.computeTrackInstructions({ item });
            if (!instructions) {
                showSnack({ message: lc('no_directions_found_for_track') });
                return;
            }
            if (item.id !== undefined) {
                await updateItem(item, { instructions }, false);
            } else {
                item.instructions = instructions;
                item = item;
            }
        } catch (error) {
            showError(error);
        } finally {
            updatingItem = false;
        }
    }

    async function startNavigation(longPress = false) {
        try {
            // Map watches isNavigating and moves both sheets
            await beginNavigation(item, longPress);
        } catch (error) {
            showError(error);
        }
    }

    // what the title block takes, 0 until it is laid out
    let titleBlockHeight = 0;
    let plannedTitleBlock = 0;
    $: if (titleBlockHeight !== plannedTitleBlock) {
        plannedTitleBlock = titleBlockHeight;
        updateSteps();
    }

    let plannedInset = bottomInset;
    $: if (bottomInset !== plannedInset) {
        plannedInset = bottomInset;
        updateSteps();
    }

    function updateSteps() {
        if (!item) {
            cards = [];
            positionCardShown = false;
            collapse = null;
            steps = [0];
            return;
        }
        cards = routeSheetCards($routeFeatures, { item }, CARD_GAP);
        cards.forEach(({ card, height, id }) => height > 0 && cardComponents.load(id, card.component));
        positionCardShown = cards.some((layout) => layout.height > 0 && layout.card.followsPosition);
        // 0 always stays the first step: the sheet treats `steps[0] === 0` as its closed state and
        // gets stuck if it is missing
        const result = [0];
        let total = headerHeight(item, titleBlockHeight);
        result.push(total + bottomInset);
        total += ACTIONS_HEIGHT;
        result.push(total + bottomInset);
        cards.forEach((layout) => {
            if (layout.height > 0) {
                total += layout.height;
                result.push(total + bottomInset);
            }
        });
        // if (listViewAvailable) {
        //     total += WEB_HEIGHT;
        //     result.push(total);
        //     const delta = Math.floor(screenHeightDips - $statusBarHeight - total);
        //     webViewHeight = WEB_HEIGHT + delta;
        //     total += delta;
        //     result.push(total);
        // }
        // the header fades on the way to the profile: the steps from there leave its room to the map
        const planned = planCollapse(result, cardStepIndex('profile'), headerHeight(item, titleBlockHeight) - COLLAPSED_TOP);
        collapse = planned.collapse;
        if (compareArrays(steps, planned.steps) === false) {
            steps = planned.steps;
        }
    }
    /** For the sheet's translation function, with its `translation` (-position): the header fades in place, the content below it moves up into its room. */
    export function collapseTransforms(translation: number) {
        const { opacity, shift } = collapseAt(-translation, collapse, isEInk);
        return {
            sheetContent: { target: content?.nativeView, translateY: -shift },
            // the content carries the header along: it stays where it is
            sheetHeader: { target: swipemenu?.nativeView, opacity, translateY: shift }
        };
    }
    /** The same fade, for the widgets over the map: undefined when the sheet does not fade a header. */
    export function collapseOpacity(translation: number) {
        return collapse ? collapseAt(-translation, collapse, isEInk).opacity : undefined;
    }
    // a tile of the header asked for a lens: the sheet rises to the card that shows it
    function showLensCard() {
        const index = cardStepIndex('profile');
        if (index > stepIndex) {
            mapContext.setBottomSheetStepIndex(index);
        }
    }
    /** The step that ends on the card, -1 when it is not shown. Steps start at 0, the header and the actions. */
    export function cardStepIndex(id: string) {
        let index = 2;
        for (const layout of cards) {
            if (layout.height > 0) {
                index++;
            }
            if (layout.id === id) {
                return layout.height > 0 ? index : -1;
            }
        }
        return -1;
    }

    let updatingItem = false;

    // the hours chip: quiet when it fails, it just goes away
    async function fetchHours() {
        try {
            await getItemsModule().loadOSMDetails(item);
        } catch (error) {
            DEV_LOG && console.error('fetchHours', error);
        }
    }
    async function getItemAddress() {
        const selected = item;
        try {
            updatingItem = true;
            const address = await packageService.getItemAddress(selected, true);
            if (!address) {
                showSnack({ message: lc('no_result_found') });
                return;
            }
            const toUpdate: Record<string, any> = { address };
            if (address.name && !selected.properties.name) {
                toUpdate.name = address.name;
            }
            await getItemsModule().mergeSelectedItemProperties(selected, toUpdate);
        } catch (error) {
            showError(error);
        } finally {
            updatingItem = false;
        }
    }

    async function updateEditedItem() {
        try {
            updatingItem = true;
            const itemsModule = mapContext.mapModule('items');
            let item = mapContext.getSelectedItem();
            const isRoute = !!item.route;
            const editingItem = mapContext.getEditingItem();
            item.image_path = editingItem.image_path;
            item.id = editingItem.id;
            delete item.properties.editingId;
            // TODO: do we always remove it?
            if (item.properties) {
                delete item.properties.style;
            }
            DEV_LOG && console.log('updateEditedItem1', item.id, editingItem.id, !!editingItem.profile, !!editingItem.stats);
            let needsChartUpdate = false;
            if (editingItem.profile && !ApplicationSettings.getBoolean('auto_fetch_profile', false)) {
                const profile = await packageService.getElevationProfile(item);
                needsChartUpdate = true;
                item['_parsedProfile'] = profile;
            }
            if (editingItem.stats && !ApplicationSettings.getBoolean('auto_fetch_stats', false)) {
                const stats = await packageService.fetchStats({ item });
                item['_parsedStats'] = stats;
                needsChartUpdate = true;
            }
            item = await itemsModule.updateItem(item, undefined, true, false);
            mapContext.selectItem({ item, isFeatureInteresting: true, peek: true, preventZoom: false });
            if (needsChartUpdate) {
                updateSteps();
                reloadCards();
            }

            if (isRoute) {
                await mapContext.mapModules.directionsPanel.cancel(false);
            }
            if (item.route) {
                itemsModule.takeItemPicture(item);
            }
        } catch (err) {
            showError(err);
        } finally {
            updatingItem = false;
        }
    }
    async function getProfile(updateView = true) {
        try {
            updatingItem = true;
            const profile = await packageService.getElevationProfile(item);
            if (profile) {
                // item.route.profile = profile;
                if (item.id !== undefined) {
                    await updateItem(item, { profile });
                } else {
                    item.profile = profile;
                    await saveItem(false);
                }
                updateSteps();
                reloadCards();
                const step = cardStepIndex('profile');
                if (updateView && step >= 0) {
                    mapContext.setBottomSheetStepIndex(step);
                }
            }
        } catch (err) {
            showError(err);
        } finally {
            updatingItem = false;
        }
    }

    async function getStats(updateView = true) {
        try {
            updatingItem = true;
            const stats = await packageService.fetchStats({ item });
            if (stats) {
                // item.route.profile = profile;
                if (item.id !== undefined) {
                    await updateItem(item, { stats });
                } else {
                    item.stats = stats;
                    await saveItem(false);
                }
                updateSteps();
                const step = cardStepIndex('stats');
                if (updateView && step >= 0) {
                    mapContext.setBottomSheetStepIndex(step);
                }
            }
        } catch (err) {
            showError(err);
        } finally {
            updatingItem = false;
        }
    }

    async function saveItem(peek = true) {
        if (itemIsEditingItem) {
            updateEditedItem();
            return;
        }
        // DEV_LOG && console.log('saveItem', item);
        try {
            updatingItem = true;
            await mapContext.saveItem(mapContext.getSelectedItem());
        } finally {
            updatingItem = false;
        }
    }

    async function updateItem(item: Item, data: Partial<Item>, peek = true) {
        try {
            updatingItem = true;
            const savedItem = await mapContext.mapModule('items').updateItem(item, data);
            mapContext.selectItem({ item: savedItem, isFeatureInteresting: true, peek });
            return savedItem;
        } catch (err) {
            showError(err);
        } finally {
            updatingItem = false;
        }
    }
    function deleteItem() {
        mapContext.mapModule('items').deleteItem(mapContext.getSelectedItem());
    }
    function hideItem() {
        mapContext.mapModule('items').hideItem(mapContext.getSelectedItem());
    }
    async function openCompass() {
        try {
            const selected = mapContext.getSelectedItem();
            let location: any = currentLocation;
            let aimingItems: any = selected ? [selected] : [];
            let updateWithUserLocation = true;
            if (itemIsRoute && !item.id) {
                updateWithUserLocation = false;
                const points = mapContext.mapModules.directionsPanel.getFeatures().filter((s) => s.geometry.type === 'Point');
                location = { lat: (points[0].geometry as Point).coordinates[1], lon: (points[0].geometry as Point).coordinates[0] };
                aimingItems = points.slice(1);
            }
            const CompassView = (await import('~/components/compass/CompassView.svelte')).default;
            await showSettingsSheet({
                parent: mapContext.getMainPage(),
                view: CompassView,
                disableDimBackground: true,
                props: {
                    standalone: true,
                    location,
                    updateWithUserLocation,
                    aimingItems
                }
            });
        } catch (error) {
            showError(error);
        }
    }

    // async function shareFile(content: string, fileName: string) {
    //     const file = knownFolders.temp().getFile(fileName);
    //     // iOS: using writeText was not adding the file. Surely because it was too soon or something
    //     // doing it sync works better but still needs a timeout
    //     // showLoading('loading');
    //     await file.writeText(content);
    //     const shareFile = new ShareFile();
    //     await shareFile.open({
    //         path: file.path,
    //         title: fileName,
    //         options: true, // optional iOS
    //         animated: true // optional iOS
    //     });
    // }

    // on iOS the first animation would not be nice so let load it right away
    // the issue must be in UIView.animate being call before a first layout
    let loaded = false;
    let loadedListeners = [];
    export async function loadView() {
        // DEV_LOG && console.log('loadView', loaded, Date.now());
        if (!loaded) {
            await new Promise((resolve) => {
                loadedListeners.push(resolve);
                loaded = true;
            });
        }
        // DEV_LOG && console.log('loadView done', loaded);
    }
    $: {
        try {
            if (infoView && loadedListeners.length > 0) {
                loadedListeners.forEach((l) => l());
                loadedListeners = [];
            }
        } catch (error) {
            console.error(error, error.stack);
        }
    }
    async function startEditingItem() {
        if (itemIsRoute && item.route.waypoints) {
            mapContext.startEditingItem(item);
        } else {
            try {
                const RoutesList = (await import('~/components/items/ItemEdit.svelte')).default;
                navigate({ page: RoutesList, props: { item } });
            } catch (error) {
                showError(error);
            }
        }
    }
    function drawerTranslationFunction(side, width, value, delta, progress) {
        const result = {
            mainContent: {
                translateX: side === 'right' ? -delta : delta
            },
            rightDrawer: {
                translateX: width + (side === 'right' ? -delta : delta)
            },
            leftDrawer: {
                translateX: (side === 'right' ? -delta : delta) - width
            },
            backDrop: {
                translateX: side === 'right' ? -delta : delta,
                opacity: progress * 0.1
            }
        };

        return result;
    }

    async function showElevationProfileSettings(event) {
        try {
            await showPopoverMenu({
                // debounceDuration: 0,
                anchor: event.object,
                vertPos: VerticalPosition.ABOVE,
                props: {
                    width: screenWidthDips * 0.8,
                    autoSizeListItem: true,
                    onCheckBox: (item, value, event) => {
                        if (item.store) {
                            (item.store as Writable<boolean>).set(value);
                        } else {
                            ApplicationSettings.setBoolean(item.key || item.id, value);
                        }
                    }
                },
                options: [
                    {
                        type: 'switch',
                        store: showGradeColors,
                        value: get(showGradeColors),
                        title: lc('show_elevation_profile_grade_colors')
                    },
                    {
                        type: 'switch',
                        store: showAscents,
                        value: get(showAscents),
                        title: lc('show_elevation_profile_ascents')
                    },
                    {
                        type: 'switch',
                        store: chartShowWaypoints,
                        value: get(chartShowWaypoints),
                        title: lc('chart_show_waypoints')
                    },
                    {
                        type: 'slider',
                        title: lc('elevation_profile_smooth_window'),
                        icon: 'mdi-window-closed-variant',
                        min: 0,
                        max: 50,
                        defaultValue: DEFAULT_ELEVATION_PROFILE_SMOOTH_WINDOW,
                        step: 1,
                        value: get(elevationProfileSmoothWindow),
                        onChange: debounce((item, value) => {
                            elevationProfileSmoothWindow.set(value);
                        }, 10)
                    },
                    {
                        type: 'slider',
                        title: lc('elevation_profile_filter_step'),
                        icon: 'mdi-filter',
                        min: 0,
                        max: 50,
                        defaultValue: DEFAULT_ELEVATION_PROFILE_FILTER_STEP,
                        step: 1,
                        value: get(elevationProfileFilterStep),
                        onChange: debounce((item, value) => {
                            elevationProfileFilterStep.set(value);
                        }, 10)
                    },
                    {
                        // the knob that decides how sharp the grades read: below the DEM resolution
                        // the profile only differentiates terrain noise
                        type: 'slider',
                        title: lc('elevation_profile_grade_baseline'),
                        icon: 'mdi-slope-uphill',
                        min: 20,
                        max: 400,
                        defaultValue: DEFAULT_ELEVATION_PROFILE_GRADE_BASELINE,
                        step: 10,
                        value: ApplicationSettings.getNumber(SETTINGS_ELEVATION_PROFILE_GRADE_BASELINE, DEFAULT_ELEVATION_PROFILE_GRADE_BASELINE),
                        onChange: debounce((item, value) => {
                            ApplicationSettings.setNumber(SETTINGS_ELEVATION_PROFILE_GRADE_BASELINE, value);
                        }, 10)
                    },
                    {
                        type: 'slider',
                        title: lc('elevation_profile_grade_min_section'),
                        icon: 'mdi-arrow-expand-horizontal',
                        min: 20,
                        max: 1000,
                        defaultValue: DEFAULT_ELEVATION_PROFILE_GRADE_MIN_SECTION,
                        step: 10,
                        value: ApplicationSettings.getNumber(SETTINGS_ELEVATION_PROFILE_GRADE_MIN_SECTION, DEFAULT_ELEVATION_PROFILE_GRADE_MIN_SECTION),
                        onChange: debounce((item, value) => {
                            ApplicationSettings.setNumber(SETTINGS_ELEVATION_PROFILE_GRADE_MIN_SECTION, value);
                        }, 10)
                    },
                    {
                        type: 'slider',
                        title: lc('elevation_profile_ascents_min_gain'),
                        icon: 'mdi-trending-up',
                        min: 0,
                        step: 20,
                        max: 1000,
                        defaultValue: DEFAULT_ELEVATION_PROFILE_ASCENTS_MIN_GAIN,
                        value: ApplicationSettings.getNumber(SETTINGS_ELEVATION_PROFILE_ASCENTS_MIN_GAIN, DEFAULT_ELEVATION_PROFILE_ASCENTS_MIN_GAIN),
                        onChange: debounce((item, value) => {
                            ApplicationSettings.setNumber(SETTINGS_ELEVATION_PROFILE_ASCENTS_MIN_GAIN, value);
                        }, 10)
                    },
                    {
                        type: 'slider',
                        title: lc('elevation_profile_ascents_dip_tolerance'),
                        icon: 'mdi-transfer-down',
                        min: 0,
                        max: 1000,
                        defaultValue: DEFAULT_ELEVATION_PROFILE_ASCENTS_DIP_TOLERANCE,
                        step: 20,
                        value: ApplicationSettings.getNumber(SETTINGS_ELEVATION_PROFILE_ASCENTS_DIP_TOLERANCE, DEFAULT_ELEVATION_PROFILE_ASCENTS_DIP_TOLERANCE),
                        onChange: debounce((item, value) => {
                            ApplicationSettings.setNumber(SETTINGS_ELEVATION_PROFILE_ASCENTS_DIP_TOLERANCE, value);
                        }, 10)
                    }
                ]
            });
        } catch (error) {
            showError(error);
        }
    }
</script>

<!-- one docked sheet: the title block, the actions and the cards sit plain on it. It stays put while the content moves up into the header's room -->
<gridlayout {...$$restProps} id="bottomSheetInner" isPassThroughParentEnabled={true} width="100%">
    <Surface class="info-sheet" horizontalAlignment={innerHorizontalAlignment} kind="sheet" visibility={item ? 'visible' : 'collapse'} width={innerWidth}>
        <absolutelayout class="ui-grabber" marginTop={8} verticalAlignment="top" />
    </Surface>
    <gridlayout
        bind:this={content}
        horizontalAlignment={innerHorizontalAlignment}
        rows={[headerHeight(item, titleBlockHeight), ACTIONS_HEIGHT, ...cards.map((layout) => layout.height), bottomInset].join(',')}
        width={innerWidth}
        on:tap={() => {}}>
        {#if loaded}
            <!-- draws nothing: it only clips the drawers it slides in -->
            <swipemenu
                bind:this={swipemenu}
                borderRadius={CARD_RADIUS}
                closeAnimationDuration={100}
                height={headerHeight(item, titleBlockHeight)}
                leftSwipeDistance={0}
                openAnimationDuration={100}
                rightSwipeDistance={0}
                translationFunction={drawerTranslationFunction}
            >
                <gridlayout prop:mainContent rows={`${titleRowHeight(item, titleBlockHeight)},*`}>
                    <ItemSheetHeader bind:this={infoView} bind:blockHeight={titleBlockHeight} hoursChip={!itemIsRoute} {item} on:fetch={fetchHours} on:tap={() => itemIsRoute && zoomToItem()}>
                        <activityindicator slot="above" busy={true} height={20} horizontalAlignment="right" marginRight={16} marginTop={12} verticalAlignment="top" visibility={updatingItem ? 'visible' : 'hidden'} width={20} />
                    </ItemSheetHeader>
                    {#if itemIsRoute}
                        <RouteStatTiles
                            docked={true}
                            {item}
                            marginTop={4}
                            omit={collapse ? ['ascent'] : []}
                            row={1}
                            {sheetWidth}
                            verticalAlignment="top"
                            on:lens={showLensCard}
                            on:when={() => showRoutePage(item, { when: true })} />
                    {/if}
                </gridlayout>
                <IconButton
                    prop:leftDrawer
                    backgroundColor={isEInk ? 'white' : colorError}
                    color={isEInk ? 'black' : colorOnError}
                    height="100%"
                    shape="none"
                    text="mdi-trash-can"
                    tooltip={lc('delete')}
                    width={60}
                    on:tap={deleteItem}
                />

                <stacklayout id="rightactions" prop:rightDrawer orientation="horizontal">
                    <IconButton
                        id="locate"
                        backgroundColor={isEInk ? 'white' : new Color(colorPrimary).setAlpha(180).hex}
                        color={isEInk ? 'black' : colorOnPrimary}
                        height="100%"
                        shape="none"
                        text="mdi-crosshairs-gps"
                        tooltip={lc('show_on_map')}
                        width={60}
                        on:tap={zoomToItem}
                    />
                    <IconButton
                        id="lock"
                        backgroundColor={isEInk ? 'white' : new Color(colorPrimary).setAlpha(180).hex}
                        color={isEInk ? 'black' : colorOnPrimary}
                        height="100%"
                        shape="none"
                        text={$itemLock ? 'mdi-lock-off-outline' : 'mdi-lock-outline'}
                        tooltip={$itemLock ? lc('item_unlock') : lc('item_lock')}
                        width={60}
                        on:tap={() => ($itemLock = !$itemLock)}
                    />
                </stacklayout>
            </swipemenu>

            <gridlayout class="info-actions" row={1}>
                <stacklayout id="bottomsheetbuttons" orientation="horizontal" verticalAlignment="middle">
                    {#each labelledActions as action (action.id)}
                        <Button
                            id={action.id}
                            class="info-action-label"
                            icon={action.text}
                            iconFontFamily={$fonts.mdi}
                            kind={action.id === mainActionId ? 'filled' : 'tonal'}
                            label={actionLabel(action)}
                            onLongPress={(event) => longPressAction(action, event)}
                            onTap={(event) => runAction(action, event)} />
                    {/each}
                    {#each roundButtons as action (action.id)}
                        <RoundButton
                            id={action.id}
                            class="info-action"
                            accessibilityLabel={actionLabel(action)}
                            icon={action.text}
                            iconFontFamily={$fonts.mdi}
                            size="bar"
                            onLongPress={(event) => longPressAction(action, event)}
                            onTap={(event) => runAction(action, event)} />
                    {/each}
                </stacklayout>
            </gridlayout>
            {#each cards as layout, index (layout.id)}
                {#if $cardComponents[layout.id]}
                    <svelte:component
                        this={$cardComponents[layout.id]}
                        bind:this={cardRefs[layout.id]}
                        class="info-card"
                        colSpan={2}
                        height={layout.height > 0 ? layout.height - CARD_GAP : 0}
                        {item}
                        margin={`${CARD_GAP} ${CARD_MARGIN} 0 ${CARD_MARGIN}`}
                        row={2 + index}
                        visibility={layout.height > 0 ? 'visible' : 'collapse'}
                    />
                {/if}
            {/each}

            <!-- <AWebView
            row={3}
            height={webViewHeight}
            displayZoomControls={false}
            bind:this="listView"
            visibility={listViewVisible ? 'visible' : 'collapse'}
            @scroll="onListViewScroll"
            isScrollEnabled={scrollEnabled}
            src={webViewSrc}
        /> -->
            <!-- <collectionView
            id="bottomsheetListView"
            row={3}
            rowHeight={40}
            items="routeInstructions"
            visibility={showListView ? 'visible' : 'hidden'}
            isBounceEnabled={false}
        >
            <v-template>
                <gridlayout columns="30,*" rows="*,auto,auto,*" rippleColor="white" on:tap={onInstructionTap(item)}>
                    <label rowSpan={4} text="getRouteInstructionIcon(item) |fonticon" class="osm" color="white" fontSize={20} verticalAlignment="middle" textAlignment='center' />
                    <label col={1} row={1} text="getRouteInstructionTitle(item)" color="white" fontSize={13} fontWeight='bold' textWrap={true} />
                </gridlayout>
            </v-template>
        </collectionView> -->
        {/if}
    </gridlayout>
</gridlayout>
