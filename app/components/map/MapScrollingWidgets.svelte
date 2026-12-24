<script lang="ts">
    import { showLayersSheet } from '~/components/layers/showLayersSheet';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import Surface from '~/components/ui/Surface.svelte';
    import { reducedMotion, setShown } from '~/components/ui/motion';
    import LocationPill from './LocationPill.svelte';
    import LocationPulse from './LocationPulse.svelte';
    import LocationRing from './LocationRing.svelte';
    import { MAP_CAPSULE_MODE_HEIGHT, MAP_CAPSULE_WIDTH, MAP_DIRECTIONS_BUTTON, MAP_GAP, MAP_SHADOW } from '~/components/ui/metrics';
    import { lc } from '@nativescript-community/l';
    import { Label } from '@nativescript-community/ui-label';
    import { HorizontalPosition, VerticalPosition } from '@nativescript-community/ui-popover';
    import { alert } from '@nativescript-community/ui-dialogs';
    import { AccessibilityRole, ApplicationSettings, GridLayout, StackLayout, Utils, View } from '@nativescript/core';
    import type { GestureEventData } from '@nativescript/core';
    import { showError } from '@shared/utils/showError';
    import { navigate } from '@shared/utils/svelte/ui';
    import type { Point } from 'geojson';
    import { onDestroy } from 'svelte';
    import { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import IconButton from '~/components/common/IconButton.svelte';
    import { isEInk, isGlass } from '~/helpers/theme';
    import ScaleView from '~/components/map/ScaleView.svelte';
    import RecordButtons from '~/routeFeatures/ride/RecordButtons.svelte';
    import { getMapContext } from '~/mapModules/MapModule';
    import UserLocationModule, { navigationModeStore, userFollowStore } from '~/mapModules/UserLocationModule';
    import type { IItem } from '~/models/Item';
    import { mapActivity, queryingLocation, watchingLocation } from '~/stores/mapStore';
    import { isNavigating, isNavigationRunning } from '~/stores/navigationStore';
    import { showNoEntry, showTurnOptions } from '~/stores/navigationStore';
    import { activeTravelProfile, travelMode, travelModeLocked } from '~/stores/travelModeStore';
    import type { TravelMode } from '~/routeFeatures/junctions/travelMode';
    import { Profiles } from '~/utils/routing';
    import { openLink, showPopoverMenu, showSnack } from '~/utils/ui';
    import { colors, fontScaleMaxed, fonts, screenHeightDips, screenWidthDips } from '~/variables';

    let { colorOnPrimary, colorOnSurface, colorOnSurfaceVariant, colorPrimary, colorSurface } = $colors;
    $: ({ colorOnPrimary, colorOnSurface, colorOnSurfaceVariant, colorPrimary, colorSurface } = $colors);

    // const currentMapZoom = 0;
    let totalDownloadProgress = 0;
    let attributionVisible = false;
    const mapContext = getMapContext();

    let selectedItem: IItem = null;

    export let isUserInteractionEnabled: boolean = true;
    /** what covers the map on the left, the landscape navigation column */
    export let leftInset = 0;
    /** the buttons at the bottom of the map, while something else sits over that part of it */
    export let hideBottom = false;

    // let scaleView: ScaleView;
    let userLocationModule: UserLocationModule = null;
    // const currentLocation: MapPos = null;
    // let lastSuggestionKey: string;
    let gridLayout: NativeViewElementNode<GridLayout>;

    const locationButtonLabelClass: string = '';
    let selectedItemHasPosition = false;

    export function getNativeView() {
        return gridLayout && gridLayout.nativeView;
    }
    mapContext.onMapReady(() => {
        userLocationModule = mapContext.mapModule('userLocation');

        const customLayers = mapContext.mapModule('customLayers');
        if (customLayers) {
            customLayers.on('datasource_download_progress', onTotalDownloadProgress);
            customLayers.on('attribution', onAttribution);
        }
        // userLocationModule.on('location', onNewLocation);
    });
    $: watchingLocationActive = !$queryingLocation && $watchingLocation;
    $: selectedItemHasPosition = selectedItem && !selectedItem.route && selectedItem.geometry.type === 'Point';
    export function onSelectedItem(item: IItem, oldItem: IItem) {
        selectedItem = item;
    }
    onDestroy(() => {
        userLocationModule = null;

        const customLayers = mapContext.mapModule('customLayers');
        if (customLayers) {
            customLayers.off('datasource_download_progress', onTotalDownloadProgress);
        }
    });

    // function onNewLocation(e: any) {
    //     currentLocation = e.data;
    // }

    function onTotalDownloadProgress(e) {
        // DEV_LOG && console.log('onTotalDownloadProgress', e.data);
        if (e.data === 100) {
            totalDownloadProgress = 0;
        } else {
            totalDownloadProgress = e.data;
        }
    }
    function onAttribution(e) {
        const devMode = mapContext.mapModule('customLayers').devMode;
        attributionVisible = !devMode && e.needsAttribution;
    }

    // while navigating, only needed to bring the camera back after a pan
    $: locationButtonVisible = !$isNavigating || !$userFollowStore;

    // iOS 26: the disc is the system's glass tinted with the accent
    $: discGlassProps = __IOS__ && isGlass ? { iosGlassEffect: { variant: 'regular', tint: colorPrimary } } : {};

    // starting to watch fills the location half with the accent, pulses out of it and brings the buttons that
    // only make sense while watching; stopping takes it all back
    let locationFill: NativeViewElementNode<GridLayout>;
    let watchingButtons: NativeViewElementNode<StackLayout>;
    let pulse: LocationPulse;
    let watchedBefore: boolean = null;
    $: watchingButtonsShown = watchingLocationActive && !$isNavigating;
    $: if (locationFill && watchingButtons) {
        updateWatching(watchingLocationActive, watchingButtonsShown);
    }
    function updateWatching(active: boolean, buttonsShown: boolean) {
        const animated = watchedBefore !== null && !isEInk;
        const changed = watchedBefore !== active;
        watchedBefore = active;
        void setShown(watchingButtons.nativeView, buttonsShown, { animated });
        if (changed) {
            fillLocation(active, animated);
            if (active && animated) {
                void pulse?.play();
            }
        }
    }
    function fillLocation(shown: boolean, animated: boolean) {
        const view = locationFill.nativeView;
        if (!animated || reducedMotion()) {
            view.opacity = shown ? 1 : 0;
            view.scaleX = view.scaleY = 1;
        } else if (shown) {
            view.scaleX = view.scaleY = 0.5;
            view.opacity = 0;
            void view.animate({ opacity: 1, scale: { x: 1, y: 1 }, duration: 260, curve: 'easeOut' });
        } else {
            void view.animate({ opacity: 0, scale: { x: 0.5, y: 0.5 }, duration: 200, curve: 'easeIn' }).then(() => (view.scaleX = view.scaleY = 1));
        }
    }

    function askUserLocation() {
        if ($isNavigationRunning) {
            // plain follow would lose the navigation tilt and offset, so re-engage the whole camera mode
            userLocationModule.navigationMode = true;
            return;
        }
        return userLocationModule?.askUserLocation();
    }
    function onWatchLocation() {
        return userLocationModule?.onWatchLocation();
    }
    function showTravelModeHelp() {
        showSnack({ message: lc('travel_mode_desc'), maxLines: 5 });
    }
    // iOS 26: the touch is on the capsule's glass button, whose top is the mode half
    let travelModeView: NativeViewElementNode<GridLayout>;
    const isModeHalf = (event: GestureEventData) => event.ios.locationInView(event.view.nativeView).y < MAP_CAPSULE_MODE_HEIGHT;
    function onCapsuleTap(event: GestureEventData) {
        if (__IOS__ && isGlass) {
            return isModeHalf(event) ? onTravelModeTap({ object: travelModeView.nativeView }) : askUserLocation();
        }
    }
    function onCapsuleLongPress(event: GestureEventData) {
        if (__IOS__ && isGlass) {
            return isModeHalf(event) ? showTravelModeHelp() : onWatchLocation();
        }
    }
    async function onTravelModeTap(event) {
        try {
            if ($travelModeLocked) {
                showSnack({ message: lc('travel_mode_locked', lc($activeTravelProfile === 'bicycle' ? 'bicycle' : $activeTravelProfile === 'pedestrian' ? 'walk' : 'car')) });
                return;
            }
            const modes: { mode: TravelMode; title: string; icon: string }[] = [
                { mode: 'walk', title: lc('walk'), icon: 'mdi-walk' },
                { mode: 'bike', title: lc('bicycle'), icon: 'mdi-bike' },
                { mode: 'car', title: lc('car'), icon: 'mdi-car' },
                { mode: 'auto', title: lc('travel_mode_auto'), icon: 'mdi-routes' }
            ];
            await showPopoverMenu({
                anchor: event.object,
                vertPos: VerticalPosition.ABOVE,
                horizPos: HorizontalPosition.ALIGN_RIGHT,
                // the mode in use is the accent one
                options: modes.map((option) => ({ ...option, color: option.mode === $travelMode ? colorPrimary : undefined })),
                props: {
                    autoSizeListItem: true,
                    // wide enough for the toggle labels, and tall enough for the whole list: rows grow with their text
                    width: Math.min(270, screenWidthDips * 0.9),
                    maxHeight: screenHeightDips * 0.7,
                    rowHeight: 60,
                    toggles: [
                        { id: 'turns', icon: 'mdi-arrow-split-vertical', label: lc('junction_turns'), selected: $showTurnOptions },
                        { id: 'noEntry', icon: 'mdi-hand-back-right', label: lc('junction_no_entry'), selected: $showNoEntry }
                    ],
                    onToggle: (toggle) => (toggle.id === 'turns' ? showTurnOptions : showNoEntry).set(toggle.selected)
                },
                onClose: (item) => {
                    if (item?.mode) {
                        $travelMode = item.mode;
                    }
                }
            });
        } catch (error) {
            showError(error);
        }
    }
    function startDirections() {
        if (selectedItem) {
            const module = mapContext.mapModule('directionsPanel');
            const geometry = selectedItem.geometry as Point;
            module.addStartOrStopPoint({ lat: geometry.coordinates[1], lon: geometry.coordinates[0] }, selectedItem.properties);
        }
    }

    async function showItemsList() {
        try {
            const RoutesList = (await import('~/components/items/ItemsList.svelte')).default;
            navigate({ page: RoutesList });
        } catch (error) {
            showError(error);
        }
    }
    async function showMapRightMenu() {
        // try {
        //     const RoutesList = (await import('~/components/Testpage.svelte')).default;
        //     navigate({ page: RoutesList });
        // } catch (error) {
        //     showError(error);
        // }
        try {
            return await showLayersSheet();
        } catch (error) {
            showError(error);
        }
    }

    // async function open3DMap() {
    //     try {
    //         const position = mapContext.getMap().getFocusPos();
    //         if (!position.altitude) {
    //             position.altitude = await packageService.getElevation(position);
    //         }
    //         const hillshadeDatasource = packageService.hillshadeLayer?.dataSource;
    //         const vectorDataSource = packageService.localVectorTileLayer?.dataSource;
    //         const customSources = mapContext.mapModules.customLayers.customSources;
    //         let rasterDataSource: TileDataSource<any, any>;
    //         customSources.some((s) => {
    //             if (s.layer instanceof RasterTileLayer) {
    //                 rasterDataSource = s.layer.options.dataSource;
    //                 return true;
    //             }
    //         });
    //         if (!rasterDataSource) {
    //             rasterDataSource = await mapContext.mapModules.customLayers.getDataSource('openstreetmap');
    //         }
    //         const component = (await import('~/components/3DMap.svelte')).default;
    //         navigate({
    //             page: component,
    //             props: {
    //                 position,
    //                 vectorDataSource,
    //                 dataSource: hillshadeDatasource,
    //                 rasterDataSource
    //             }
    //         });
    //     } catch (err) {
    //         showError(err);
    //     }
    // }

    function onAttributionTap() {
        const customLayers = mapContext.mapModule('customLayers');
        if (customLayers) {
            const attributions = customLayers.getAllAtributions();
            const label = new Label();
            label.style.padding = '10 20 0 20';
            label.color = colorOnSurface as any;
            label.linkColor = colorPrimary;
            label.html = attributions.join('<br/>');
            label.textWrap = true;
            label.on('linkTap', (e) => openLink(e['link']));
            return alert({
                title: lc('attributions'),
                view: label,
                okButtonText: lc('ok')
            });
        }
    }
    async function stopDatasourceDownload() {
        try {
            mapContext.mapModule('customLayers')?.stopDownloads();
        } catch (error) {
            showError(error);
        }
    }
    async function onListItemLongPress() {
        try {
            if (ApplicationSettings.getBoolean('list_longpress_camera', false)) {
                const intent = new android.content.Intent('android.media.action.STILL_IMAGE_CAMERA_SECURE');
                intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
                Utils.android.getApplicationContext().startActivity(intent);
            }
        } catch (error) {
            showError(error);
        }
    }
</script>

<gridlayout bind:this={gridLayout} id="scrollingWidgets" {...$$restProps} clipToBounds={false} columns="auto,*,auto" isPassThroughParentEnabled={true} {isUserInteractionEnabled} rows="auto,*,auto,auto">
    <stacklayout id="stack1" clipToBounds={false} col={2} row={2} verticalAlignment="bottom" visibility={hideBottom ? 'collapse' : 'visible'}>
        <!-- a turn arrow in a tinted diamond. The margin is the room of the shadow: a parent clips what is drawn outside its bounds -->
        <gridlayout
            id="directions"
            accessible={!__ANDROID__}
            accessibilityLabel={lc('directions')}
            accessibilityRole={AccessibilityRole.Button}
            height={MAP_DIRECTIONS_BUTTON + MAP_SHADOW * 2}
            horizontalAlignment="center"
            margin={`0 ${MAP_GAP - MAP_SHADOW} ${MAP_GAP - MAP_SHADOW} ${MAP_GAP - MAP_SHADOW}`}
            visibility={!$isNavigating && selectedItemHasPosition ? 'visible' : 'hidden'}
            width={MAP_DIRECTIONS_BUTTON + MAP_SHADOW * 2}
            on:tap={() => !((__IOS__ && isGlass) || __ANDROID__) && startDirections()}>
            {#if (__IOS__ && isGlass) || __ANDROID__}
                <!-- the platform's button (iOS 26: the glass one, Android: the Material one), a square turned by 45 and tinted with the accent
                     (its css background). The arrow is a label over it that takes no touch: the button is the touched view, so it reacts -->
                <mdbutton class="map-directions-diamond" accessibilityLabel={lc('directions')} variant={__ANDROID__ ? 'flat' : 'prominentGlass'} on:tap={startDirections} />
                <label class="map-directions-glyph" fontFamily={$fonts.ph} isUserInteractionEnabled={false} text="ph-arrow-bend-up-right" />
            {:else}
                <gridlayout class="map-directions-diamond">
                    <label class="map-directions-icon" fontFamily={$fonts.ph} text="ph-arrow-bend-up-right" />
                </gridlayout>
            {/if}
        </gridlayout>
        <stacklayout bind:this={watchingButtons} visibility="collapse">
            <!-- the shape the position dot takes: the arrow of the heading-up map. The glyph points up-left: 45 sets it upright -->
            <RoundButton
                accessibilityLabel={lc('heading_up')}
                floating={true}
                horizontalAlignment="center"
                icon={$navigationModeStore ? 'phf-navigation-arrow' : 'ph-navigation-arrow'}
                iconFontFamily={$navigationModeStore ? $fonts.phf : $fonts.ph}
                margin={`0 ${MAP_GAP} ${MAP_GAP} ${MAP_GAP}`}
                onTap={() => (userLocationModule.navigationMode = !$navigationModeStore)}
                prominent={$navigationModeStore}
                rotation={45}
                size="bar" />
            <RecordButtons />
        </stacklayout>
        <!-- one capsule: the mode half above the location half, which fills with the accent while watching -->
        <!-- the surface's margin is the room of its shadow, which is drawn outside it: a parent clips what is outside its bounds.
             Not a padding: a native layout also clips its children to its padding -->
        <gridlayout
            id="location"
            clipToBounds={false}
            height={MAP_CAPSULE_WIDTH + MAP_CAPSULE_MODE_HEIGHT + MAP_SHADOW * 2}
            margin={`0 ${MAP_GAP - MAP_SHADOW} ${MAP_GAP - MAP_SHADOW} ${MAP_GAP - MAP_SHADOW}`}
            visibility={locationButtonVisible ? 'visible' : 'collapse'}
            width={MAP_CAPSULE_WIDTH + MAP_SHADOW * 2}>
            <!-- iOS 26: the surface is a glass button, which reacts to the touch only when it is the view touched: the content takes none, the button tells the halves apart -->
            <Surface interactive={true} kind="floating" margin={MAP_SHADOW} onLongPress={onCapsuleLongPress} onTap={onCapsuleTap} shape="capsule">
                <gridlayout isUserInteractionEnabled={!(__IOS__ && isGlass)} rows={`*,${MAP_CAPSULE_WIDTH}`}>
                    <gridlayout bind:this={travelModeView} id="travelMode" accessible={!__ANDROID__} accessibilityLabel={lc('travel_mode')} accessibilityRole={AccessibilityRole.Button} on:longPress={() => !__ANDROID__ && showTravelModeHelp()} on:tap={(event) => !__ANDROID__ && onTravelModeTap(event)}>
                        {#if __ANDROID__}
                            <!-- the half is the Material button, empty, and its content is over it and takes no touch -->
                            <mdbutton class="ui-textbtn" accessibilityLabel={lc('travel_mode')} variant="text" on:longPress={showTravelModeHelp} on:tap={onTravelModeTap} />
                        {/if}
                        <gridlayout isUserInteractionEnabled={!__ANDROID__}>
                            <label
                                color={colorOnSurface}
                                fontFamily={Profiles[$activeTravelProfile].fontFamily ? $fonts[Profiles[$activeTravelProfile].fontFamily] : $fonts.mdi}
                                fontSize={20 * $fontScaleMaxed}
                                text={Profiles[$activeTravelProfile].icon}
                                textAlignment="center"
                                verticalAlignment="middle" />
                            {#if $travelModeLocked}
                                <label class="mdi" color={colorOnSurfaceVariant} fontSize={13} horizontalAlignment="right" margin="0 6 4 0" text="mdi-lock" verticalAlignment="bottom" />
                            {:else if $travelMode === 'auto'}
                                <label
                                    backgroundColor={colorOnSurfaceVariant}
                                    borderRadius={8}
                                    color={colorSurface}
                                    fontSize={10}
                                    fontWeight="bold"
                                    height={16}
                                    horizontalAlignment="right"
                                    margin="0 4 4 0"
                                    text="A"
                                    textAlignment="center"
                                    verticalAlignment="bottom"
                                    verticalTextAlignment="middle"
                                    width={16} />
                            {/if}
                        </gridlayout>
                    </gridlayout>
                    <gridlayout accessible={!__ANDROID__} accessibilityLabel={lc('user_location')} accessibilityRole={AccessibilityRole.Button} row={1} on:tap={() => !__ANDROID__ && askUserLocation()} on:longPress={() => !__ANDROID__ && onWatchLocation()}>
                        {#if __ANDROID__}
                            <mdbutton class="ui-textbtn" accessibilityLabel={lc('user_location')} variant="text" on:longPress={onWatchLocation} on:tap={askUserLocation} />
                        {/if}
                        <!-- scaled and faded as one when watching starts; the e-ink ring around the disc is its border -->
                        <gridlayout bind:this={locationFill} class="map-locate-fill" height={MAP_CAPSULE_WIDTH - 8} isUserInteractionEnabled={!__ANDROID__} opacity={0} width={MAP_CAPSULE_WIDTH - 8}>
                            <gridlayout class={__IOS__ && isGlass ? 'map-locate-disc glass' : 'map-locate-disc'} {...discGlassProps} />
                        </gridlayout>
                        <label
                            ios:iosAccessibilityAdjustsFontSize={false}
                            color={watchingLocationActive ? colorOnPrimary : isEInk ? colorOnSurface : colorPrimary}
                            fontFamily={watchingLocationActive ? $fonts.phf : $fonts.ph}
                            fontSize={24 * $fontScaleMaxed}
                            isUserInteractionEnabled={!__ANDROID__}
                            text={watchingLocationActive ? 'phf-gps-fix' : 'ph-crosshair-simple'}
                            textAlignment="center"
                            verticalAlignment="middle" />
                    </gridlayout>
                    <absolutelayout class="ui-capsule-separator" row={1} />
                </gridlayout>
            </Surface>
            <!-- centred on the locate half of the capsule: the spinner until the fix, the pulses when watching starts. In the wrapper, so it
                 follows the capsule: it is drawn outside it, and the wrapper and its parents do not clip -->
            <gridlayout
                height={MAP_CAPSULE_WIDTH + 24}
                horizontalAlignment="center"
                isPassThroughParentEnabled={true}
                isUserInteractionEnabled={false}
                margin={`0 0 ${MAP_SHADOW + MAP_CAPSULE_WIDTH / 2 - (MAP_CAPSULE_WIDTH + 24) / 2} 0`}
                verticalAlignment="bottom"
                width={MAP_CAPSULE_WIDTH + 24}>
                <LocationRing color={colorPrimary} horizontalAlignment="center" size={MAP_CAPSULE_WIDTH - 8} spinning={$queryingLocation} verticalAlignment="middle" />
                <LocationPulse bind:this={pulse} color={colorPrimary} size={MAP_CAPSULE_WIDTH - 8} />
            </gridlayout>
        </gridlayout>
    </stacklayout>
    <stacklayout id="stack2" horizontalAlignment="left" marginTop={80} row={2} verticalAlignment="bottom" visibility={$isNavigating || hideBottom ? 'collapse' : 'visible'}>
        <!-- <mdbutton on:tap={open3DMap} class="small-floating-btn" color={colorPrimary} text="mdi-video-3d" /> -->
        <RoundButton
            id="list"
            accessibilityLabel={lc('items')}
            floating={true}
            icon="ph-list-checks"
            margin={`0 ${MAP_GAP} ${MAP_GAP} ${MAP_GAP}`}
            onLongPress={onListItemLongPress}
            onTap={showItemsList}
            size="bar"
        />
        <RoundButton
            id="layers"
            accessibilityLabel={lc('layers')}
            floating={true}
            icon="ph-stack"
            margin={`0 ${MAP_GAP} ${MAP_GAP} ${MAP_GAP}`}
            onLongPress={() => mapContext.selectStyle()}
            onTap={showMapRightMenu}
            size="bar"
        />
    </stacklayout>

    <!-- grows to the left of the capsule, level with its location half: the button under the thumb never moves -->
    <LocationPill col={1} horizontalAlignment="right" marginBottom={MAP_GAP + (MAP_CAPSULE_WIDTH - 32) / 2} row={2} verticalAlignment="bottom" />
    <IconButton
        col={1}
        horizontalAlignment="left"
        isSelected={true}
        isVisible={!$isNavigating && attributionVisible}
        row={2}
        text="mdi-information-outline"
        tooltip={lc('attributions')}
        verticalAlignment="bottom"
        on:tap={onAttributionTap} />

    <gridlayout
        class="panel"
        borderRadius={20}
        col={1}
        columns="auto,auto"
        horizontalAlignment="left"
        marginBottom={10}
        row={2}
        verticalAlignment="bottom"
        visibility={totalDownloadProgress > 0 ? 'visible' : 'collapse'}>
        <label color={colorOnSurface} fontSize={13} padding={10} text={lc('downloading_area', Math.round(totalDownloadProgress))} verticalTextAlignment="center" />
        <mdbutton
            class="mdi"
            accessibilityLabel={lc('cancel')}
            col={1}
            color={colorOnSurface}
            fontSize={13}
            marginRight={10}
            text="mdi-close"
            variant="text"
            width={40}
            on:tap={stopDatasourceDownload}
        />
    </gridlayout>

    <gridlayout
        class="panel"
        borderRadius={20}
        col={1}
        horizontalAlignment="left"
        marginBottom={10}
        row={2}
        verticalAlignment="bottom"
        visibility={$mapActivity && !(totalDownloadProgress > 0) ? 'visible' : 'collapse'}>
        <label color={colorOnSurface} fontSize={13} padding={10} text={$mapActivity?.text} verticalTextAlignment="center" />
    </gridlayout>

    <progress
        colSpan={3}
        row={3}
        value={totalDownloadProgress > 0 ? totalDownloadProgress : ($mapActivity?.progress ?? 0)}
        verticalAlignment="bottom"
        visibility={totalDownloadProgress > 0 || $mapActivity ? 'visible' : 'collapse'} />
</gridlayout>
