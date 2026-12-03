<script context="module" lang="ts">
    import { Template } from '@nativescript-community/svelte-native/components';
    import { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import type { MassifLayer, MassifSource } from '@nativescript-community/ui-massifmaps/api';
    import { CollectionView } from '@nativescript-community/ui-collectionview';
    import { HorizontalPosition, VerticalPosition } from '@nativescript-community/ui-popover';
    import { showPopover } from '@nativescript-community/ui-popover/svelte';
    import { DismissReasons } from '@nativescript-community/ui-snackbar';
    import {
        AccessibilityRole,
        Application,
        ApplicationSettings,
        Color,
        ContentView,
        GridLayout,
        ObservableArray,
        StackLayout,
        SwipeDirection,
        type SwipeGestureEventData,
        TextField,
        Utils,
        View
    } from '@nativescript/core';
    import { debounce } from '@nativescript/core/utils';
    import { showBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte';
    import { showError } from '@shared/utils/showError';
    import { createEventDispatcher } from '@shared/utils/svelte/ui';
    import type { Feature, Point } from 'geojson';
    import { type ComponentType, onDestroy } from 'svelte';
    import type { Readable } from 'svelte/store';
    import IconButton from '~/components/common/IconButton.svelte';
    import Pill from '~/components/common/Pill.svelte';
    import { GeoLocation } from '~/handlers/GeoHandler';
    import { formatDistance } from '~/helpers/formatter';
    import { getDistance } from '~/helpers/geolib';
    import { fullLangStore, lc } from '~/helpers/locale';
    import { Themes, isEInk, onThemeChanged } from '~/helpers/theme';
    import { type DirectionsMode, type DirectionsPlace, featureDirectionsModes } from '~/mapModules/mapFeatures';
    import { formatter } from '~/mapModules/ItemFormatter';
    import { getMapContext } from '~/mapModules/MapModule';
    import type { RouteDragHost } from '~/mapModules/RouteDragModule';
    import type { IItem, IItem as Item, RouteInstruction, RouteProfile, RouteStats, DirectionWayPoint as WayPoint } from '~/models/Item';
    import { Route } from '~/models/Item';
    import { packageService } from '~/services/PackageService';
    import {
        Profiles,
        defaultProfileCostingOptions,
        getSavedProfile,
        getValhallaSettings,
        instructionsFromResult,
        removeSavedProfile,
        savedProfile,
        valhallaSettingColor,
        valhallaSettingIcon
    } from '~/utils/routing';
    import { activityFromRoute } from '~/utils/routeAnalysis/activity';
    import { flatSpeedKmh } from '~/utils/routeAnalysis/speeds';
    import type { ValhallaProfile } from '~/utils/routing';
    import { type MapPos, boundsOfPositions, computeDistanceBetween, fromPosition, isLocationOnPath, toPosition } from '~/utils/geo';
    import { computeInsertionIndex } from '~/mapModules/features/routeWaypoint';
    import { ClickType, type ElementClickData, type FeatureClickData, type MapClickData } from '~/mapModules/MapModule';
    import { SETTINGS_DEFAULT_DIRECTION_PROFILE } from '~/utils/constants';
    import { showSliderPopover, showSnack } from '~/utils/ui';
    import { ellipsiseString, promiseSeq } from '~/utils/utils';
    import { colors, fontScaleMaxed, fonts, windowInset } from '~/variables';

    interface ItemFeature extends Feature {
        route?: Route;
        profile?: RouteProfile;
        instructions?: RouteInstruction[];
        stats?: RouteStats;
    }

    function interpolate(coord1, coord2, t) {
        return [coord1[0] + (coord2[0] - coord1[0]) * t, coord1[1] + (coord2[1] - coord1[1]) * t];
    }

    function computeStepsOnePass(coords, stepKm, totalLengthKm) {
        const startTime = Date.now();
        const steps = [];
        let cumulative = 0;
        let nextStepDist = stepKm;
        const levels = [100, 50, 10, 5, 1];
        for (let i = 0; i < coords.length - 1 && nextStepDist <= totalLengthKm; i++) {
            const a = coords[i];
            const b = coords[i + 1];
            const segLen = getDistance(a, b);

            while (nextStepDist <= cumulative + segLen) {
                const t = (nextStepDist - cumulative) / segLen;
                const point = interpolate(a, b, t);
                steps.push({
                    geometry: {
                        type: 'Point',
                        coordinates: point
                    },
                    level: levels.findIndex((l) => (nextStepDist / 1000) % l === 0) + 1,
                    distFromStart: nextStepDist,
                    distFromStartStr: (nextStepDist / 1000).toFixed(),
                    distToEnd: totalLengthKm - nextStepDist,
                    distToEndStr: ((totalLengthKm - nextStepDist) / 1000).toFixed()
                });
                nextStepDist += stepKm;
            }
            cumulative += segLen;
        }
        DEV_LOG && console.log('computesteps', Date.now() - startTime);
        return steps;
    }

    function routingResultToJSON(computed: Awaited<ReturnType<typeof packageService.computeRoute>>, costing_options, waypoints, positions: MapPos[]) {
        DEV_LOG && console.log('routingResultToJSON', waypoints);
        const instructions = instructionsFromResult(computed.instructions);
        const route = {
            costing_options,
            waypoints: waypoints.map((w) => {
                if (w.properties.showOnMap) {
                    w.properties.index = isLocationOnPath({ lat: w.geometry.coordinates[1], lon: w.geometry.coordinates[0] }, positions, false, true, 50);
                }
                return w;
            }),
            totalTime: computed.totalTime,
            totalDistance: computed.totalDistance
        } as Route;

        return { route, instructions };
    }

    const COLLECTIONVIEW_HEIGHT = 100;
    /** m: a point this close to a waypoint is that waypoint */
    const MIN_WAYPOINT_DISTANCE = 10;
    // what stays of the panel under the status bar once a route is computed
    const STRIP_HEIGHT = 36;
    /** The grabber of the expanded panel: the handle alone */
    const GRABBER_HEIGHT = 20;
    /** Characters of each end of the collapsed summary */
    const SUMMARY_NAME_LENGTH = 18;
</script>

<script lang="ts">
    let { colorAccentContainer, colorBackground, colorError, colorHairline, colorOnPrimary, colorOnSurface, colorOnSurfaceVariant, colorOutline, colorPrimary, colorSurfaceFill } = $colors;
    $: ({ colorAccentContainer, colorBackground, colorError, colorHairline, colorOnPrimary, colorOnSurface, colorOnSurfaceVariant, colorOutline, colorPrimary, colorSurfaceFill } = $colors);
    const mapContext = getMapContext();
    const dispatch = createEventDispatcher();
    let _routeDataSource: MassifSource<'massif::GeoJSONVectorTileDataSource'>;
    let _routeLayer: MassifLayer<'massif::VectorTileLayer'>;
    let waypoints: ObservableArray<WayPoint> = new ObservableArray([]);
    let nbWayPoints = 0;
    let features: ItemFeature[] = [];
    // the route the sheet shows: the one a new waypoint is placed on when several alternatives are computed
    let focusedRoute: ItemFeature = null;
    // a route's polyline is rebuilt from its geometry: once per route, not per call
    const routePositions = new WeakMap<ItemFeature, MapPos[]>();
    interface RouteSnapshot {
        waypoints: any[];
        routes: ItemFeature[];
        focused: ItemFeature;
    }
    const MAX_HISTORY = 20;
    /** The routes computed so far with the waypoints they go through, `historyIndex` is the one shown */
    let history: RouteSnapshot[] = [];
    let historyIndex = -1;
    $: canUndo = historyIndex > 0;
    $: canRedo = historyIndex < history.length - 1;
    let profile = ApplicationSettings.getString(SETTINGS_DEFAULT_DIRECTION_PROFILE, 'pedestrian') as ValhallaProfile;
    // a mode a feature adds (public transport...) is not a Valhalla profile: it has its own options and result
    const modes = featureDirectionsModes();
    let activeMode: DirectionsMode = null;
    let modeOptions: ComponentType = null;
    let modeHistoryItems: Readable<unknown[]>;
    $: modeHistoryItems = activeMode?.history?.items;
    $: loadModeOptions(activeMode);
    let bicycle_type: 'enduro' | 'road' | 'normal' | 'gravel' | 'mountain' = ApplicationSettings.getString('bicycle_type', 'normal') as any;
    let pedestrian_type: 'normal' | 'mountainairing' | 'running' = ApplicationSettings.getString('pedestrian_type', 'normal') as any;
    const showOptions = true;
    let loading = false;
    let loaded = false;
    let gridLayout: NativeViewElementNode<GridLayout>;
    let topLayout: NativeViewElementNode<StackLayout>;
    const loadedListeners = [];
    let currentTranslationY = -440;
    let computeMultiple = false;
    const costingOptions = { use_ferry: 0, shortest: false };
    const shouldSaveSettings = true;
    let pedestrianIcon = 'alpimaps-directions_walk';
    let bicycleIcon = 'alpimaps-touring';
    let requestProfile = ApplicationSettings.getBoolean('auto_fetch_profile', false);
    let requestStats = ApplicationSettings.getBoolean('auto_fetch_stats', false);

    $: buttonsColor = colorOnSurface;

    export let editingItem: IItem = null;
    export let translationY = 0;
    export let translationFunction: Function = null;

    const used_settings = {
        common: ['service_factor', 'service_penalty', 'use_living_streets', 'use_tracks', 'use_ferry'],
        pedestrian: ['walking_speed', 'weight', 'use_hills', 'max_hiking_difficulty', 'step_penalty', 'driveway_factor', 'walkway_factor', 'sidewalk_factor', 'alley_factor', 'use_roads'],
        bicycle: ['use_hills', 'weight', 'avoid_bad_surfaces', 'use_roads', 'cycling_speed', 'non_network_penalty', 'exclude_unpaved'],
        auto: ['use_highways', 'use_distance', 'use_tolls', 'alley_factor'],
        motorcycle: ['use_highways', 'use_tolls', 'use_trails']
    };

    export let profileCostingOptions = {
        pedestrian: getSavedProfile('pedestrian', 'default', { ...defaultProfileCostingOptions.pedestrian }),
        bicycle: getSavedProfile('bicycle', 'default', { ...defaultProfileCostingOptions.bicycle }),
        auto: getSavedProfile('auto', 'default', { ...defaultProfileCostingOptions.auto }),
        motorcycle: getSavedProfile('motorcycle', 'default', { ...defaultProfileCostingOptions.motorcycle })
    };
    DEV_LOG && console.log('profileCostingOptions', JSON.stringify(profileCostingOptions));
    const saveProfileSettings = debounce(
        (profile: ValhallaProfile) => {
            if (shouldSaveSettings) {
                savedProfile(profile, 'default', profileCostingOptions[profile]);
            }
        },
        500,
        { leading: true }
    );

    function resetProfileSettings(profile: ValhallaProfile) {
        profileCostingOptions[profile] = { ...defaultProfileCostingOptions[profile] };
        DEV_LOG && console.log('resetProfileSettings', profile, JSON.stringify(profileCostingOptions[profile]));
        removeSavedProfile(profile, 'default');
    }

    function valhallaSettingsDefaultValue(profile: ValhallaProfile, key, currentOptions?) {
        switch (key) {
            case 'service_factor':
                return 1;
            case 'service_penalty':
                return 15;
            case 'use_living_streets':
                return 0.1;
            case 'use_tracks':
                return 0.5;
            case 'use_hills':
                return profile === 'bicycle' ? getBicycleUseHills() : getPedestrianUseHills();
            case 'max_hiking_difficulty':
                // return pedestrian_type === 'mountainairing' ? 6 : 3;
                // always return 6 to ensure we use all available paths
                return 6;
            case 'step_penalty':
                return getPedestrianStepPenalty();
            case 'driveway_factor':
                return 5;
            case 'use_ferry':
                return 0;
            case 'walkway_factor':
                return 1;
            case 'walking_speed':
                if (currentOptions?.hasOwnProperty('weight')) {
                    return walkingSpeed() * (1 - currentOptions['weight'] * 0.4);
                }
                return walkingSpeed();
            case 'sidewalk_factor':
                return 1;
            case 'avoid_bad_surfaces':
                return profile === 'bicycle' ? getBicycleAvoidSurface() : 0.25;
            case 'use_roads':
                return 0.25;
            case 'non_network_penalty':
                return 0;
            case 'cycling_speed':
                if (currentOptions?.hasOwnProperty('weight')) {
                    return getBicycleSpeed() * (1 - currentOptions['weight'] * 0.4);
                }
                return getBicycleSpeed();
            case 'use_highways':
                return 0.5;
            case 'use_distance':
                return 0;
            case 'use_tolls':
                return 0.5;
            case 'alley_factor':
                return profile === 'auto' ? 1 : 2;
            case 'use_trails':
                return 0;
            case 'bicycle_type':
                switch (bicycle_type) {
                    case 'enduro':
                    case 'mountain':
                        return 'Mountain';
                    case 'gravel':
                        return 'Cross';
                    case 'road':
                        return 'Road';
                    default:
                        return 'Hybrid';
                }
            case 'weight':
                return 0;
            case 'exclude_unpaved':
                return false;
        }
    }
    function switchValhallaSetting(key: string, options: any = profileCostingOptions) {
        try {
            if (options === profileCostingOptions) {
                options = profileCostingOptions[profile];
            }
            const settings = getValhallaSettings(key, options[key]);
            if (Array.isArray(settings)) {
                const index = settings.indexOf(options[key]);
                options[key] = settings[(index + 1) % settings.length];
            } else {
                if (options[key] === settings.max) {
                    options[key] = settings.min;
                } else {
                    options[key] = settings.max;
                }
            }
            profileCostingOptions = profileCostingOptions; // for svelte to see the update
            saveProfileSettings(profile);
        } catch (error) {
            console.error(key, error, error.stack);
        }
    }
    // function valhallaSettingColor(key: string, options: any = profileCostingOptions) {
    //     try {
    //         if (options === profileCostingOptions) {
    //             options = profileCostingOptions[profile];
    //         }
    //         let settings = getValhallaSettings(key);
    //         if (Array.isArray(settings)) {
    //             const index = Math.max(settings.indexOf(options[key]), 0);
    //             return new Color('white').setAlpha(((index + 1) / settings.length) * 255).hex;
    //         } else {
    //             let perc = ((options[key] || settings.min) - settings.min) / (settings.max - settings.min);
    //             if (key.endsWith('_factor') || key.endsWith('_penalty')) {
    //                 perc = 1 - perc;
    //             }
    //             return new Color('white').setAlpha(perc * 126 + 126).hex;
    //         }
    //     } catch (error) {
    //         console.error(key, error);
    //     }
    // }

    function setProfile(p: ValhallaProfile) {
        profile = p;
        ApplicationSettings.setString(SETTINGS_DEFAULT_DIRECTION_PROFILE, p);
        // to trigger an update
        profileCostingOptions = profileCostingOptions;
    }

    // function peekHeight() {
    //     return Math.round(Utils.layout.toDeviceIndependentPixels(nativeView.getMeasuredHeight()));
    // }

    // let steps= [peekHeight];

    onDestroy(() => {
        if (_routeDataSource) {
            _routeDataSource = null;
        }

        if (_routeLayer) {
            // _routeLayer.setVectorElementEventListener(null);
            _routeLayer = null;
        }
    });

    function getRouteDataSource() {
        if (!_routeDataSource) {
            _routeDataSource = mapContext.getMap().source('source.directions', { type: 'geojson', defaultLayerBuffer: 0, simplifyTolerance: 2, minZoom: 0, maxZoom: 24 });
            _routeDataSource.createLayer('directions');
        }
        return _routeDataSource;
    }

    // while a point of the route is dragged, the route steps back behind the preview that replaces a part of it
    const DRAG_DIMMED_OPACITY = 0.3;
    const routeDragHost: RouteDragHost = {
        getRoute() {
            if (!visible || loading || activeMode) {
                return null;
            }
            const routes = features.filter((feature) => feature.route);
            const item = routes.find((route) => route === mapContext.getSelectedItem()) ?? (routes.length === 1 ? routes[0] : null);
            // a waypoint added or removed since the computing: the route no longer goes through the list
            if (!item || item.route.waypoints.length !== waypoints.length || waypoints['_array'].some((waypoint, index) => waypoint.properties.id !== item.route.waypoints[index].properties.id)) {
                return null;
            }
            return {
                id: item.properties.id,
                positions: getRoutePositions(item),
                waypoints: waypoints['_array'].map((waypoint) => ({ lat: waypoint.geometry.coordinates[1], lon: waypoint.geometry.coordinates[0] })),
                profile: item.properties.class,
                costingOptions: item.route.costing_options,
                totalDistance: item.route.totalDistance,
                totalTime: item.route.totalTime,
                singleRoute: routes.length === 1
            };
        },
        setRouteDimmed(dimmed) {
            _routeLayer?.opacity(dimmed ? DRAG_DIMMED_OPACITY : 1);
        },
        commit: (index, position) => insertWayPointAndRecompute(index, position)
    };

    function updateRouteLayer() {
        cancel();
        const oldLayer = _routeLayer;
        _routeLayer = null;
        getRouteLayer(false);
        mapContext.replaceLayer(oldLayer, _routeLayer);
    }
    function getRouteLayer(add = true) {
        if (!_routeLayer) {
            _routeLayer = mapContext.getMap().buildLayer(`layer.directions.${mapContext.innerDecoder.handle}`, {
                type: 'vector',
                source: getRouteDataSource().id,
                style: mapContext.innerDecoder.id,
                labelRenderOrder: 'VECTOR_TILE_RENDER_ORDER_LAST',
                clickRadius: ApplicationSettings.getNumber('route_click_radius', 16),
                layerBlendingSpeed: 0,
                labelBlendingSpeed: 0
            });
            _routeLayer.onFeatureClick((e) => {
                const info = mapContext.featureClickData(e);
                const feature = features.find((f) => f.properties.id === info.featureData.id);
                if (feature && info.clickType === ClickType.LONG && repeatWayPoint(feature)) {
                    e.consumed = true;
                    return;
                }
                if (feature) {
                    mapContext.selectItem({ item: feature as any, isFeatureInteresting: true });
                    e.consumed = true;
                    return;
                }
                e.consumed = mapContext.vectorTileElementClicked(info);
            });
            if (add) {
                mapContext.addLayer(_routeLayer, 'directions');
            }
            mapContext.mapModule('routeDrag')?.attach(routeDragHost);
        }
        return _routeLayer;
    }
    function reversePoints() {
        if (waypoints.length > 1) {
            waypoints.splice(0, waypoints.length, ...waypoints.reverse());
            waypoints.forEach((w, index) => {
                if (w.properties.isStart) {
                    w.properties.isStart = false;
                    w.properties.isStop = true;
                    waypoints.setItem(index, w);
                } else if (w.properties.isStop) {
                    w.properties.isStart = true;
                    w.properties.isStop = false;
                    waypoints.setItem(index, w);
                }
            });
            setLayerGeoJSONString();
            show();
        }
    }

    function addInternalWayPoint(position: MapPos, metaData?, index?: number) {
        const id = Date.now() + '';
        const toAdd: ItemFeature = {
            type: 'Feature',
            properties: {
                id,
                showOnMap: false,
                ...metaData
            },
            geometry: {
                type: 'Point',
                coordinates: [position.lon, position.lat]
            }
        };
        toAdd.properties.name = metaData.title || metaData.name;
        if (metaData.isStart) {
            features.unshift(toAdd);
            waypoints.unshift(toAdd as any);
        } else {
            features.push(toAdd);
            if (index === undefined) {
                waypoints.push(toAdd as any);
            } else {
                waypoints.splice(index, 0, toAdd as any);
            }
        }
        try {
            updateWayPointLines();
        } catch (err) {
            console.error(err, err.stack);
        }
        nbWayPoints++;
    }

    function updateWayPointLines() {
        features = features.filter((f) => f.geometry.type !== 'LineString');
        let lastWp: { geometry: Point };
        waypoints.forEach((w, i) => {
            if (lastWp) {
                const id = Date.now() + '' + i;
                features.push({
                    type: 'Feature',
                    properties: {
                        id,
                        class: 'waypointline',
                        text: formatDistance(getDistance(lastWp.geometry.coordinates, w.geometry.coordinates))
                    },
                    geometry: {
                        type: 'LineString',
                        coordinates: [lastWp.geometry.coordinates, w.geometry.coordinates]
                    }
                });
            }
            lastWp = w;
        });
    }
    export function addInternalStartPoint(position: MapPos, metaData?) {
        const firstPoint = waypoints.getItem(0);
        if (firstPoint?.properties.isStart) {
            firstPoint.properties.isStart = false;
            firstPoint.properties.isStop = waypoints.length === 1;
            waypoints.setItem(0, firstPoint);
        }
        addInternalWayPoint(position, {
            isStart: true,
            isStop: false,
            ...metaData
        });
        setLayerGeoJSONString();
        show();
    }
    async function loadView() {
        if (!loaded) {
            await new Promise((resolve) => {
                loadedListeners.push(resolve);
                loaded = true;
            });
        }
    }
    $: gridLayout && loadedListeners.forEach((l) => l());
    $: editingItem && show(editingItem);
    $: pedestrianIcon = formatter.getRouteIcon('pedestrian', pedestrian_type);
    $: bicycleIcon = formatter.getRouteIcon('bicycle', bicycle_type);

    function addInternalStopPoint(position: MapPos, metaData?) {
        const lastPoint = waypoints.getItem(waypoints.length - 1);
        if (lastPoint.geometry.coordinates[0] === position.lon && lastPoint.geometry.coordinates[1] === position.lat) {
            return;
        }
        if (lastPoint?.properties.isStop) {
            lastPoint.properties.isStop = false;
            lastPoint.properties.isStart = waypoints.length === 1;
            waypoints.setItem(waypoints.length - 1, lastPoint);
        }

        addInternalWayPoint(position, {
            isStart: false,
            isStop: true,
            ...metaData
        });
        setLayerGeoJSONString();
        show();
    }
    async function show(editingItem?: IItem) {
        try {
            if (editingItem) {
                const actualWaypoints = JSON.parse(JSON.stringify(editingItem.route.waypoints));
                waypoints.splice(0, waypoints.length);
                waypoints.push(...actualWaypoints);
                nbWayPoints = waypoints.length;
                features.splice(0, features.length);
                features.push(...actualWaypoints);
                updateWayPointLines();
                setLayerGeoJSONString();
            }
            await loadView();
            // an edit makes the computed route stale
            routeComputed = false;
            setPanelState('expanded');
            const nView = topLayout.nativeView;
            const height = nView.getMeasuredHeight();
            const superParams = {
                target: nView,
                translate: {
                    x: 0,
                    y: 0
                },
                duration: 200
            };
            const params = translationFunction ? translationFunction(height, 0, 1, superParams) : superParams;
            await nView.animate(params);
            currentTranslationY = 0;
        } catch (error) {
            showError(error);
        }
    }
    type PanelState = 'hidden' | 'expanded' | 'collapsed';
    let panelState: PanelState = 'hidden';
    // a computed route is what makes the panel collapsible
    let routeComputed = false;
    let summary = { icon: '', fontFamily: '', text: '' };
    $: stripHeight = STRIP_HEIGHT * $fontScaleMaxed;
    // iOS lays the panel out under the safe area by itself, Android gets the status bar as its padding
    function statusInset() {
        return __IOS__ ? (Application.ios.window?.safeAreaInsets?.top ?? 0) : $windowInset.top;
    }
    // the screen position of the panel's bottom, which the measured height only has on Android
    function panelBottom() {
        return Utils.layout.toDeviceIndependentPixels(topLayout.nativeView.getMeasuredHeight()) + (__IOS__ ? statusInset() : 0);
    }
    // the panel's target resting state is what the map has to make room for, not where it is mid-animation
    function setPanelState(state: PanelState) {
        panelState = state;
        // collapsed, the strip grows a blank cap that ends up under the status bar
        stripCap = state === 'collapsed' ? statusInset() : 0;
        syncPanelInsets();
    }
    function syncPanelInsets() {
        translationY = panelState === 'hidden' ? 0 : panelState === 'expanded' ? panelBottom() + 10 : statusInset() + stripHeight + 10;
        mapContext.setFocusInset('directions', panelState === 'hidden' ? null : { top: translationY });
    }
    let stripCap = 0;
    // the whole panel stays laid out and slides up until only its bottom strip remains in view: what is above
    // the strip is slid away. Not the strip's own height: right after a compute shows it again, it still has
    // the one of its last layout (with the cap of a previous collapse), not counted in the panel's height
    function collapsedOffset() {
        const panel = topLayout.nativeView;
        return (__IOS__ ? statusInset() : 0) + Utils.layout.toDeviceIndependentPixels(panel.effectiveBorderTopWidth + panel.effectivePaddingTop + gridLayout.nativeView.getMeasuredHeight());
    }
    async function collapsePanel() {
        try {
            if (panelState !== 'expanded') {
                return;
            }
            const { fontFamily, icon } = activeMode ? { icon: activeMode.icon, fontFamily: undefined } : profiles.find((profileBtn) => profileBtn.id === profile);
            summary = {
                icon,
                fontFamily,
                // each end is cut on its own: a long start name must not hide the destination
                text: `${ellipsiseString(formatter.getItemTitle(waypoints.getItem(0)), SUMMARY_NAME_LENGTH)} → ${ellipsiseString(formatter.getItemTitle(waypoints.getItem(waypoints.length - 1)), SUMMARY_NAME_LENGTH)}`
            };
            setPanelState('collapsed');
            const offset = collapsedOffset();
            if (!isEInk) {
                const nView = topLayout.nativeView;
                await nView.animate({ target: nView, translate: { x: 0, y: -offset }, duration: 200 });
            }
            currentTranslationY = -offset;
        } catch (error) {
            showError(error);
        }
    }
    function onStripSwipe(event: SwipeGestureEventData) {
        if (event.direction === SwipeDirection.up) {
            if (routeComputed) {
                collapsePanel();
            }
        } else if (event.direction === SwipeDirection.down && panelState === 'collapsed') {
            expandPanel();
        }
    }
    function onStripTap() {
        if (panelState === 'collapsed') {
            expandPanel();
        } else if (routeComputed) {
            collapsePanel();
        }
    }
    // what the panel and the sheet leave of the map: the fit follows their changes while they settle
    function fitRoutes() {
        const routeBounds = features.filter((feature) => feature.route).flatMap((feature) => [feature.properties.zoomBounds.southwest, feature.properties.zoomBounds.northeast]);
        mapContext.zoomToItem({ item: { properties: { zoomBounds: boundsOfPositions(routeBounds) } }, forceZoomOut: true, followInsets: true });
    }
    async function expandPanel() {
        try {
            setPanelState('expanded');
            // the expanded panel takes the room the profile was shown in
            mapContext.hideBottomSheetCard('profile');
            if (routeComputed) {
                fitRoutes();
            }
            const nView = topLayout.nativeView;
            await nView.animate({ target: nView, translate: { x: 0, y: 0 }, duration: isEInk ? 0 : 200 });
            currentTranslationY = 0;
        } catch (error) {
            showError(error);
        }
    }
    // a relayout (waypoint list, rotation, font scale) moves the panel's bottom
    function onLayoutChanged() {
        if (panelState === 'hidden') {
            return;
        }
        syncPanelInsets();
        if (panelState === 'collapsed') {
            currentTranslationY = -collapsedOffset();
        }
    }
    let expanded = false;
    async function expand() {
        try {
            if (expanded) {
                return;
            }
            expanded = true;
            const nView = collectionView.nativeView;
            const params = {
                target: nView,
                height: COLLECTIONVIEW_HEIGHT * 2,
                duration: 100
            };
            await nView.animate(params);
        } catch (error) {
            expanded = false;
            showError(error);
        }
    }
    async function collapse() {
        try {
            if (!expanded) {
                return;
            }
            expanded = false;
            const nView = collectionView.nativeView;
            const params = {
                target: nView,
                height: COLLECTIONVIEW_HEIGHT,
                duration: 100
            };
            await nView.animate(params);
        } catch (error) {
            expanded = true;
            showError(error);
        }
    }
    async function onExpandedChevron() {
        if (expanded) {
            collapse();
        } else {
            expand();
        }
    }
    async function hide() {
        if (!loaded) {
            return;
        }
        const nView = topLayout.nativeView;
        const height = nView.getMeasuredHeight();
        const superParams = {
            target: nView,
            translate: {
                x: 0,
                y: -height
            },
            duration: 200
        };
        const params = translationFunction ? translationFunction(height, -height, 0, superParams) : superParams;
        currentTranslationY = -height;
        routeComputed = false;
        setPanelState('hidden');
        return nView.animate(params);
    }
    export let visible = false;
    $: visible = panelState !== 'hidden';
    export async function addStartPoint(position: MapPos, metaData?) {
        addInternalStartPoint(position, metaData);
    }
    export const START_DIRECTION_DEST = 'startDirDest';
    export async function addStartOrStopPoint(position: MapPos, metaData?) {
        const startDirectionWithDestination = ApplicationSettings.getBoolean(START_DIRECTION_DEST, false); // if (waypoints.length === 0 ) {
        if (waypoints.length === 0) {
            if (startDirectionWithDestination) {
                addInternalStopPoint(position, metaData);
            } else {
                addInternalStartPoint(position, metaData);
            }
        } else {
            if (startDirectionWithDestination) {
                addInternalStartPoint(position, metaData);
            } else {
                addInternalStopPoint(position, metaData);
            }
        }
    }
    export async function addStopPoint(position: MapPos, metaData?) {
        addInternalStopPoint(position, metaData);
    }
    export async function addWayPoint(position: MapPos, metaData?, canBeStartStop = true) {
        const startDirectionWithDestination = ApplicationSettings.getBoolean(START_DIRECTION_DEST, false); // if (waypoints.length === 0 ) {
        // mapContext.getMap().getOptions().setClickTypeDetection(true);
        // }
        if (startDirectionWithDestination) {
            if (waypoints.length === 0 || (canBeStartStop && waypoints.getItem(waypoints.length - 1).properties.isStop === false)) {
                addInternalStopPoint(position, metaData);
            } else {
                addInternalStartPoint(position, metaData);
            }
        } else {
            if (waypoints.length === 0 || (canBeStartStop && waypoints.getItem(0).properties.isStart === false)) {
                addInternalStartPoint(position, metaData);
            } else {
                addInternalStopPoint(position, metaData);
            }
        }

        mapContext.selectItem({ item: { geometry: { type: 'Point', coordinates: [position.lon, position.lat] }, properties: {} }, isFeatureInteresting: true, setSelected: true });
    }

    // The waypoint added last is the one a new waypoint comes after: the start when a route is built from its destination.
    function isLastAddedWayPoint(waypoint: { properties: { id?: string } }) {
        const startDirectionWithDestination = ApplicationSettings.getBoolean(START_DIRECTION_DEST, false);
        const lastAdded = waypoints.getItem(startDirectionWithDestination ? 0 : waypoints.length - 1);
        return lastAdded.properties.id === waypoint.properties.id;
    }
    // Selecting a waypoint again makes it the next step, which is how a loop is drawn; selecting the last one does nothing.
    function repeatWayPoint(feature: ItemFeature) {
        if (feature.geometry.type !== 'Point') {
            return false;
        }
        const index = waypoints.findIndex((item) => item.properties.id === feature.properties.id);
        if (index === -1) {
            return false;
        }
        const waypoint = waypoints.getItem(index);
        if (!isLastAddedWayPoint(waypoint)) {
            const { id, isStart, isStop, showOnMap, ...metaData } = waypoint.properties;
            const [lon, lat] = waypoint.geometry.coordinates;
            addWayPoint({ lat, lon }, metaData, false);
        }
        return true;
    }

    export function onVectorElementClicked(data: ElementClickData) {
        const { clickType, metaData } = data;
        if (clickType === ClickType.LONG && waypoints.length > 0 && metaData.userMarker) {
            const location = mapContext.mapModule('userLocation')?.lastUserLocation;
            if (location) {
                mapContext.unFocusSearch();
                addWayPoint({ lat: location.lat, lon: location.lon }, { title: lc('user_location') });
                return true;
            }
        }
    }

    export function onVectorTileClicked(data: FeatureClickData) {
        const { clickType, featureData, featureLayerName, position } = data;
        if (clickType === ClickType.LONG && waypoints.length > 0) {
            mapContext.unFocusSearch();
            featureData.layer = featureLayerName;
            // executeOnMainThread(() => {
            addWayPoint(position, featureData);
            // });
            return true;
        }
    }

    export function onMapClicked(e: { data: MapClickData }) {
        const { clickType, position } = e.data;
        if (clickType === ClickType.LONG && waypoints.length > 0) {
            // executeOnMainThread(() => {
            addWayPoint(position);
            // });
            return true;
        }
        // with the route selected, a tap would only unselect it: the point is what the user is after, to add it as a waypoint
        if (clickType === ClickType.SINGLE && features.includes(mapContext.getSelectedItem() as ItemFeature)) {
            mapContext.selectItem({ item: { geometry: { type: 'Point', coordinates: [position.lon, position.lat] }, properties: {} }, isFeatureInteresting: true });
            return true;
        }
    }

    export function getFeatures() {
        return features;
    }
    export function cancel(unselect = true) {
        waypoints = new ObservableArray([]);
        nbWayPoints = 0;
        history = [];
        historyIndex = -1;
        clearRouteDatasource();
        modes.forEach((mode) => mode.clear?.());
        if (unselect) {
            mapContext.unselectItem();
        }
        dispatch('cancel');
        return hide();
    }
    function walkingSpeed() {
        return flatSpeedKmh(activityFromRoute({ type: 'pedestrian', subtype: pedestrian_type }));
    }
    function getBicycleSpeed() {
        return flatSpeedKmh(activityFromRoute({ type: 'bicycle', subtype: bicycle_type }));
    }
    function getBicycleUseHills() {
        switch (bicycle_type) {
            case 'enduro':
            case 'mountain':
                return 1;
            case 'gravel':
            case 'road':
                return 0.5;
            default:
                return 0.25;
        }
    }
    function getPedestrianUseHills() {
        switch (pedestrian_type) {
            case 'mountainairing':
                return 1;
            default:
                return 0.5;
        }
    }
    function getPedestrianStepPenalty() {
        switch (pedestrian_type) {
            case 'running':
                return 130;
            default:
                return 10;
        }
    }

    function getBicycleAvoidSurface() {
        switch (bicycle_type) {
            case 'enduro':
                return 0;
            case 'mountain':
                return 0.25;
            case 'gravel':
                return 0.25;
            case 'road':
                return 0.75;
            default:
                return 0.5;
        }
    }
    function getWalkingSpeed() {
        switch (pedestrian_type) {
            case 'running':
                return 10;
            default:
                return 4;
        }
    }

    async function computeAndAddRoute(optionsWithStyle: { [k: string]: any; style?: any } = {}) {
        if (waypoints.length <= 1) {
            return;
        }
        let route: { route: Route; instructions: RouteInstruction[]; stats?: RouteStats; profile?: RouteProfile };
        let positions;
        const { style, ...options } = optionsWithStyle;
        const points = waypoints['_array'].map((r) => ({ lat: r.geometry.coordinates[1], lon: r.geometry.coordinates[0] }));
        const costing_options = {
            [profile]: Object.assign({}, costingOptions, profileCostingOptions[profile], options || {})
        };

        if (profile === 'bicycle') {
            switch (bicycle_type) {
                case 'enduro':
                case 'mountain':
                    costing_options[profile]['bicycle_type'] = 'Mountain';
                    break;
                case 'gravel':
                    costing_options[profile]['bicycle_type'] = 'Cross';
                    break;
                case 'road':
                    costing_options[profile]['bicycle_type'] = 'Road';
                    break;
                default:
                    costing_options[profile]['bicycle_type'] = 'Hybrid';
                    break;
            }
        }
        const profile_used_settings = used_settings[profile].concat(used_settings.common);
        profile_used_settings.forEach((key) => {
            if (!costing_options[profile].hasOwnProperty(key)) {
                costing_options[profile][key] = valhallaSettingsDefaultValue(profile, key, costing_options[profile]);
            }
        });

        let startTime = Date.now();
        DEV_LOG && console.log('calculateRoute', profile, JSON.stringify(points), JSON.stringify(costing_options));
        try {
            const computed = await packageService.computeRoute({ points, profile, costingOptions: costing_options });
            DEV_LOG && console.log('got route', computed.totalDistance, computed.totalTime, Date.now() - startTime, 'ms');
            positions = computed.positions;
            startTime = Date.now();
            route = routingResultToJSON(computed, costing_options, waypoints.toJSON().slice(0), positions);
            DEV_LOG && console.log('parsed route', requestStats, Date.now() - startTime, 'ms');
            if (requestStats) {
                route.stats = await packageService.fetchStats({ positions, route: route.route, profile });
            }
            if (requestProfile) {
                route.profile = await packageService.getElevationProfile(null, positions);
            }
        } catch (error) {
            showError(error, { forcedMessage: 'error computing route: ' + ellipsiseString(error.message, 30), showAsSnack: true });
            console.error('error computing route', profile, error, JSON.stringify(points), JSON.stringify(costing_options));
            return;
        }

        if (route && positions) {
            const startTime = Date.now();
            const id = Date.now();
            const totalDist = route.route.totalDistance;
            const stepDist = totalDist > 30000 ? 10000 : totalDist > 10000 ? 5000 : 1000;
            const item: any = {
                type: 'Feature',
                _parsedRoute: route.route,
                _parsedInstructions: route.instructions,
                _parsedStats: route.stats,
                _parsedProfile: route.profile,
                get stats() {
                    return this._parsedStats;
                },
                get instructions() {
                    return this._parsedInstructions;
                },
                get route() {
                    return this._parsedRoute;
                },
                get profile() {
                    return this._parsedProfile;
                },
                properties: {
                    name: formatter.getItemTitle(waypoints.getItem(0)) + ' - ' + formatter.getItemTitle(waypoints.getItem(waypoints.length - 1)),
                    hasRealName: false,
                    class: profile,
                    id,
                    zoomBounds: boundsOfPositions(positions),
                    route: {
                        ...route.route,
                        type: profile,
                        subtype: profile === 'pedestrian' ? pedestrian_type : profile === 'bicycle' ? bicycle_type : undefined
                    },
                    ...(style ? { style: { color: style.color } } : {}),
                    ...(route.profile ? { profile: { dplus: route.profile.dplus, dmin: route.profile.dmin } } : {})
                },
                _geometry: JSON.stringify({ type: 'LineString', coordinates: positions.map(toPosition) }),
                get geometry() {
                    if (!this._parsedGeometry) {
                        this._parsedGeometry = JSON.parse(this._geometry);
                    }
                    return this._parsedGeometry;
                },
                toJSON() {
                    return { type: this.type, id: this.id, properties: this.properties, geometry: this.geometry, stats: this.stats, route: this.route, instructions: this.instructions };
                }
            };
            if (ApplicationSettings.getBoolean('route_compute_steps', false)) {
                route.route.steps = computeStepsOnePass(item.geometry.coordinates, stepDist, totalDist);
            }
            if (editingItem) {
                item.properties.editingId = editingItem.id;
                // item.properties.id = editingItem.propertiesid;
            }
            features.push(item);
            if (requestStats) {
                // the layer lands on the item, which the sheet reads again once it does
                import('~/routeFeatures/road/auto').then(({ computeRiskLayer }) => computeRiskLayer(item)).catch(showError);
            }
            DEV_LOG && console.log('prepared route item', Date.now() - startTime, 'ms', JSON.stringify(route.route.waypoints));
            return item as ItemFeature;
        }
    }
    function waypointPlace(waypoint: WayPoint) {
        const [lon, lat] = waypoint.geometry.coordinates;
        return { name: formatter.getItemTitle(waypoint), position: { lat, lon } };
    }
    async function loadModeOptions(mode: DirectionsMode) {
        modeOptions = null;
        const component = await mode?.options?.();
        // another mode may have been picked while this one loaded
        if (mode === activeMode) {
            modeOptions = component?.default ?? null;
        }
    }
    // a mode's result is not a single route to select: it lives in its own sheet or layer
    export async function computeMode() {
        if (!activeMode) {
            return;
        }
        try {
            // like a route: the straight lines between the points would cross the result
            clearCurrentRoutes(false);
            clearWaypointLines(false);
            setLayerGeoJSONString();
            await activeMode.compute({ from: waypointPlace(waypoints.getItem(0)), to: waypointPlace(waypoints.getItem(waypoints.length - 1)) });
        } catch (error) {
            showError(error);
        }
    }
    /** Replaces the route's points, and picks the mode asked for. */
    export function setPlaces(places: DirectionsPlace[], modeId?: string) {
        const id = Date.now();
        const restored: ItemFeature[] = places.map(({ name, position }, index) => ({
            type: 'Feature',
            properties: { id: id + index + '', showOnMap: false, isStart: index === 0, isStop: index === places.length - 1, name },
            geometry: { type: 'Point', coordinates: [position.lon, position.lat] }
        }));
        waypoints.splice(0, waypoints.length);
        waypoints.push(...(restored as any));
        nbWayPoints = restored.length;
        features.splice(0, features.length);
        features.push(...restored);
        updateWayPointLines();
        setLayerGeoJSONString();
        activeMode = modes.find((mode) => mode.id === modeId) ?? null;
    }
    /** Where the selected point would be inserted in the route, null when it cannot be one of its waypoints. Not computed yet: the cheapest straight-line insertion. */
    export function previewWayPointInsertion(item: IItem) {
        if (activeMode || loading || waypoints.length < 2 || item?.route || item?.geometry?.type !== 'Point') {
            return null;
        }
        const routeItem = getRouteItem();
        const [lon, lat] = item.geometry.coordinates;
        const position = { lat, lon };
        const points: MapPos[] = waypoints['_array'].map((waypoint) => ({ lat: waypoint.geometry.coordinates[1], lon: waypoint.geometry.coordinates[0] }));
        if (points.some((point) => computeDistanceBetween(point, position) < MIN_WAYPOINT_DISTANCE)) {
            return null;
        }
        return computeInsertionIndex(position, points, routeItem && getRoutePositions(routeItem));
    }
    /** The item is a waypoint of the route being planned. */
    export function isRouteWayPoint(item: IItem) {
        return !!item?.properties?.id && waypoints['_array'].some((waypoint) => waypoint.properties.id === item.properties.id);
    }
    export function removeRouteWayPoint(item: IItem) {
        const waypoint = waypoints['_array'].find((candidate) => candidate.properties.id === item?.properties?.id);
        if (waypoint) {
            mapContext.unselectItem();
            clearWayPoint(waypoint);
        }
    }
    export function getRoutePositions(routeItem: ItemFeature) {
        if (!routePositions.has(routeItem)) {
            routePositions.set(routeItem, packageService.getRouteItemPoses(routeItem));
        }
        return routePositions.get(routeItem);
    }
    function getRouteItem() {
        return features.includes(focusedRoute) ? focusedRoute : features.find((feature) => feature.route);
    }
    export function insertWayPointAt(index: number, position: MapPos, metaData?) {
        if (index <= 0) {
            addInternalStartPoint(position, metaData);
        } else if (index >= waypoints.length) {
            addInternalStopPoint(position, metaData);
        } else {
            addInternalWayPoint(position, { isStart: false, isStop: false, ...metaData }, index);
            setLayerGeoJSONString();
        }
    }
    function copyWayPoints(source: any[]) {
        return source.map((waypoint) => ({ ...waypoint, properties: { ...waypoint.properties } }));
    }
    function takeSnapshot(): RouteSnapshot {
        return { waypoints: copyWayPoints(waypoints['_array']), routes: features.filter((feature) => feature.route), focused: focusedRoute };
    }
    function restoreRoute({ focused, routes, waypoints: previousWaypoints }: RouteSnapshot) {
        // copies: the waypoints are edited in place, which must not reach the history
        const restored = copyWayPoints(previousWaypoints);
        waypoints.splice(0, waypoints.length);
        waypoints.push(...restored);
        nbWayPoints = waypoints.length;
        features = [...restored, ...routes];
        focusedRoute = focused;
        // an end point insertion re-expanded the panel, the route put back is a computed one
        routeComputed = routes.length > 0;
        setLayerGeoJSONString();
        if (focused) {
            mapContext.selectItem({ item: focused as Item, isFeatureInteresting: true, showButtons: true });
        }
    }
    /** A route was computed and is shown: it is what an undo comes back to. A drag only gets here on release, with the route it computes. */
    function pushHistory() {
        history = [...history.slice(0, historyIndex + 1), takeSnapshot()].slice(-MAX_HISTORY);
        historyIndex = history.length - 1;
    }
    export function undoRoute() {
        if (canUndo && !loading) {
            historyIndex--;
            restoreRoute(history[historyIndex]);
        }
    }
    export function redoRoute() {
        if (canRedo && !loading) {
            historyIndex++;
            restoreRoute(history[historyIndex]);
        }
    }
    /** Inserts a waypoint into the computed route and computes it again. A failed compute puts the previous route back, a snack offers to undo. */
    export async function insertWayPointAndRecompute(index: number, position: MapPos, metaData?) {
        const snapshot = takeSnapshot();
        insertWayPointAt(index, position, metaData);
        await computeRoutes();
        // computing failed: the route would be gone, and the point with it
        if (!features.some((feature) => feature.route)) {
            restoreRoute(snapshot);
            return;
        }
        const added = historyIndex;
        // not awaited: the caller is done once the route is computed, the snack stays 4 s
        showSnack({ message: lc('waypoint_added'), actionText: lc('undo'), hideDelay: 4000 }).then((result) => {
            if (result?.reason === DismissReasons.ACTION && historyIndex === added) {
                undoRoute();
            }
        });
    }
    /** Adds the item as a waypoint, at the place of the computed route its position is on. A route not computed yet is left as is. */
    export async function addWayPointToRoute(item: IItem) {
        const insertion = previewWayPointInsertion(item);
        if (!insertion || item.geometry.type !== 'Point') {
            return;
        }
        const [lon, lat] = item.geometry.coordinates;
        const { id, isStart, isStop, showOnMap, ...metaData } = item.properties ?? {};
        if (getRouteItem()) {
            await insertWayPointAndRecompute(insertion.index, { lat, lon }, metaData);
        } else {
            insertWayPointAt(insertion.index, { lat, lon }, metaData);
        }
    }
    async function computeRoutes(forceOnline = false) {
        try {
            loading = true;
            clearCurrentRoutes(false);
            clearWaypointLines(false);
            let itemToFocus: ItemFeature;
            const usingOnline = forceOnline || !packageService.offlineRoutingSearchService();
            DEV_LOG && console.log('usingOnline', usingOnline);
            if (computeMultiple) {
                let options = [];
                if (profile === 'bicycle') {
                    options = [
                        {},
                        { shortest: true, style: { color: '#5994e0' } },
                        { avoid_bad_surfaces: 1, use_hills: 1, use_roads: 1, non_network_penalty: 0, style: { color: '#AD5FC4' } },
                        { avoid_bad_surfaces: 1, use_hills: 0, use_roads: 1, non_network_penalty: 25, style: { color: '#5FC476' } },
                        { avoid_bad_surfaces: 1, use_hills: 1, use_roads: 0, non_network_penalty: 50, style: { color: '#C49F5F' } }
                    ];
                } else if (profile === 'pedestrian') {
                    options = [
                        {},
                        { shortest: true, style: { color: '#5994e0' } },
                        // very steep
                        { use_roads: 0, use_hills: 1, style: { color: '#AD5FC4' } },
                        // least steep
                        { use_roads: 0, use_hills: 0.4, step_penalty: 60, style: { color: '#5FC476' } }
                    ];
                } else {
                    options = [
                        {},
                        { shortest: true, style: { color: '#5994e0' } },
                        { shortest: false, use_tolls: 1, use_highways: 1, style: { color: '#AD5FC4' } },
                        { shortest: false, use_tolls: 0, use_highways: 1, style: { color: '#5FC476' } },
                        { shortest: false, use_highways: 0, style: { color: '#C49F5F' } }
                    ];
                }
                const results = usingOnline
                    ? await promiseSeq(
                          options.map((opts) => () => computeAndAddRoute(opts)),
                          500 // we add a delay or we will get a Too Many requests error
                      )
                    : await Promise.all(options.map((opts) => computeAndAddRoute(opts)));
                itemToFocus = results.reduce(function (prev, current) {
                    return prev?.route?.totalTime > current?.route?.totalTime ? current : prev;
                });
            } else {
                itemToFocus = await computeAndAddRoute();
            }
            setLayerGeoJSONString();
            focusedRoute = itemToFocus ?? null;
            if (itemToFocus) {
                pushHistory();
                routeComputed = true;
                // the strip's inset is registered before the sheet raises: the fit follows both
                collapsePanel();
                mapContext.selectItem({
                    item: itemToFocus as Item,
                    isFeatureInteresting: true,
                    showButtons: true,
                    // a profile computed with the route: the collapsed panel leaves the room to show it
                    showCard: itemToFocus.profile ? 'profile' : undefined
                });
                fitRoutes();
            }
        } catch (error) {
            // cancel();
            showError(error || 'failed to compute route');
        } finally {
            loading = false;
        }
    }
    function ensureRouteLayer() {
        return getRouteLayer() !== null;
    }
    function setLayerGeoJSONString() {
        ensureRouteLayer();
        // TODO: fix the timeout should not be needed, but without the first setLayerGeoJSONString wont show anything
        setTimeout(() => {
            _routeDataSource.setGeoJSON(1, {
                type: 'FeatureCollection',
                features
            });
        }, 0);
    }
    function clearRouteDatasource() {
        if (_routeDataSource) {
            features = [];
            _routeDataSource.deleteLayer(1);
            _routeDataSource.createLayer('directions');
        }
    }
    function clearCurrentRoutes(shouldUpdateGeoJSONLayer = true) {
        const lengthBefore = features.length;
        features = features.filter((f) => !f.route);
        if (lengthBefore !== features.length) {
            mapContext.unselectItem();
            if (shouldUpdateGeoJSONLayer) {
                setLayerGeoJSONString();
            }
        }
    }
    function clearWaypointLines(shouldUpdateGeoJSONLayer = true) {
        features = features.filter((f) => f.geometry.type !== 'LineString');
        if (shouldUpdateGeoJSONLayer) {
            setLayerGeoJSONString();
        }
    }

    function unfocus(textField: TextField) {
        textField.clearFocus();
    }

    // let startTF: NativeViewElementNode<TextField>;
    // let stopTF: NativeViewElementNode<TextField>;

    function clearWayPoint(item) {
        try {
            let index = -1;
            waypoints.some((d, i) => {
                if (d === item) {
                    index = i;
                    return true;
                }
                return false;
            });
            if (index >= 0) {
                waypoints.splice(index, 1);
                nbWayPoints--;
                const fIndex = features.findIndex((f) => f.properties.id === item.properties.id);
                if (fIndex >= 0) {
                    features.splice(fIndex, 1);
                }
                if (waypoints.length) {
                    if (waypoints.length > 1 && index === waypoints.length) {
                        const lastPoint = waypoints.getItem(waypoints.length - 1);
                        if (!lastPoint.properties?.isStop) {
                            lastPoint.properties.isStop = true;
                            waypoints.setItem(waypoints.length - 1, lastPoint);
                        }
                    }
                    updateWayPointLines();
                    clearCurrentRoutes(false);
                    setLayerGeoJSONString();
                } else {
                    cancel(true);
                }
            }
        } catch (error) {
            console.error(error, error.stack);
            showError(error);
        }
    }

    function toggleWayPointShowOnMap(item) {
        try {
            let index = -1;
            waypoints.some((d, i) => {
                if (d === item) {
                    index = i;
                    return true;
                }
                return false;
            });
            if (index >= 0) {
                item.properties.showOnMap = !item.properties.showOnMap;
                waypoints.setItem(index, item);
            }
        } catch (error) {
            showError(error);
        }
    }

    async function showProfileSettings(profile: ValhallaProfile, event) {
        try {
            const profile_used_settings = used_settings[profile].concat(used_settings.common);

            function generateSettings() {
                return profile_used_settings.map((key) => ({
                    title: lc(key),
                    defaultValue: defaultProfileCostingOptions[profile][key] ?? valhallaSettingsDefaultValue(profile, key),
                    value: profileCostingOptions[profile][key],
                    ...getValhallaSettings(key, profileCostingOptions[profile][key]),
                    onChange(value) {
                        if (value !== null) {
                            profileCostingOptions[profile][key] = value;
                        } else {
                            delete profileCostingOptions[profile][key];
                        }
                        profileCostingOptions = profileCostingOptions; // for svelte to see the update
                        saveProfileSettings(profile);
                    }
                }));
            }
            const SliderPopover = (await import('~/components/directions/DirectionsSettingsPopover.svelte')).default;

            const options = (profile === 'bicycle' ? ['enduro', 'road', 'normal', 'gravel', 'mountain'] : profile === 'pedestrian' ? ['normal', 'mountainairing', 'running'] : ['normal']).map(
                (key) => ({
                    value: key,
                    fontFamily: Profiles[profile].fontFamily ? $fonts[Profiles[profile].fontFamily] : undefined,
                    text: formatter.getRouteIcon(profile, key)
                })
            );
            const settings = generateSettings();
            await showPopover({
                view: SliderPopover,
                anchor: event.object,
                vertPos: VerticalPosition.ALIGN_TOP,
                props: {
                    elevation: __ANDROID__ ? 3 : 0,
                    margin: 4,
                    title: profileLabel(profile),
                    titleIcon: Profiles[profile].icon,
                    titleIconFontFamily: Profiles[profile].fontFamily ? $fonts[Profiles[profile].fontFamily] : undefined,
                    currentOption: profile === 'bicycle' ? bicycle_type : pedestrian_type,
                    onCheckBox: (item, value) => {
                        item.onChange(value);
                    },
                    onOptionChange: (value) => {
                        if (profile === 'bicycle') {
                            bicycle_type = value;
                            ApplicationSettings.setString('bicycle_type', bicycle_type);
                            // in valhalla bicycle_type only changes speed, surface speed and worse quality surface allowed

                            // we reapply default we want to change per activity
                            // ['cycling_speed', 'use_hills', 'avoid_bad_surfaces'].forEach((k) => (profileCostingOptions[profile][k] = valhallaSettingsDefaultValue(profile, k)));
                        } else {
                            pedestrian_type = value;
                            ApplicationSettings.setString('pedestrian_type', pedestrian_type);
                            // we reapply default we want to change per activity
                            // ['walking_speed', 'use_hills', 'step_penalty', 'max_hiking_difficulty'].forEach((k) => (profileCostingOptions[profile][k] = valhallaSettingsDefaultValue(profile, k)));
                        }
                        return generateSettings();
                    },
                    onReset: () => {
                        resetProfileSettings(profile);
                        return generateSettings();
                    },
                    settings,
                    options
                }
            });
        } catch (error) {
            showError(error);
        }
    }

    async function setSliderCostingOptions(key: string, event, options: any = profileCostingOptions) {
        try {
            if (options === profileCostingOptions) {
                options = profileCostingOptions[profile];
            }
            const settings = getValhallaSettings(key, options[key]);
            await showSliderPopover({
                debounceDuration: 0,
                anchor: event.object,
                vertPos: VerticalPosition.BELOW,
                ...settings,
                value: options[key],
                onChange(value) {
                    if (value !== null) {
                        options[key] = value;
                    } else {
                        delete options[key];
                    }
                    profileCostingOptions = profileCostingOptions; // for svelte to see the update
                    saveProfileSettings(profile);
                },
                step: null,
                title: lc(key),
                icon: event.object.text
            });
            // const SliderPopover = (await import('~/components/common/SliderPopover.svelte')).default;
            // await showPopover({
            //     view: SliderPopover,
            //     anchor: event.object,
            //     props: {
            //         title: lc(key),
            //         icon: event.object.text,
            //         ...settings,
            //         value: options[key],
            //         onChange(value) {
            //             options[key] = value;
            //             saveProfileSettings(profile);
            //         }
            //     }
            // });
        } catch (err) {
            showError(err);
        }
    }

    function onItemReordered(e) {
        (e.view as ContentView).content.animate({ opacity: 1, duration: 150 });
        const length = waypoints.length;
        waypoints.forEach((item, index) => {
            item.properties.isStart = index === 0;
            item.properties.isStop = index === length - 1;
            waypoints.setItem(index, item);
        });
        updateWayPointLines();
        setLayerGeoJSONString();
    }
    function onItemReorderStarting(e) {
        (e.view as ContentView).content.animate({ opacity: 0.8, duration: 150 });
    }

    async function showMoreOptions(event) {
        try {
            const SliderPopover = (await import('~/components/directions/DirectionsSettingsPopover.svelte')).default;
            const settings = [
                {
                    type: 'switch',
                    id: 'auto_fetch_profile',
                    title: lc('auto_fetch_profile'),
                    subtitle: lc('auto_fetch_profile_desc'),
                    value: requestProfile
                },
                {
                    type: 'switch',
                    id: 'auto_fetch_stats',
                    title: lc('auto_fetch_stats'),
                    subtitle: lc('auto_fetch_stats_desc'),
                    value: requestStats
                },
                {
                    type: 'switch',
                    id: 'route_compute_steps',
                    title: lc('route_compute_steps'),
                    subtitle: lc('route_compute_steps_desc'),
                    value: ApplicationSettings.getBoolean('route_compute_steps', false)
                }
            ];
            await showPopover({
                view: SliderPopover,
                anchor: event.object,
                vertPos: VerticalPosition.ALIGN_TOP,
                props: {
                    onCheckBox(item, value) {
                        ApplicationSettings.setBoolean(item.id, value);
                        switch (item.id) {
                            case 'auto_fetch_profile':
                                requestProfile = value;
                                break;
                            case 'auto_fetch_stats':
                                requestStats = value;
                                break;
                        }
                    },
                    settings
                }
            });
        } catch (error) {
            showError(error);
        }
    }

    // stations, stops and cities first: these are what a journey starts and ends at
    async function pickPlace(event): Promise<any> {
        const SearchModal = (await import('~/components/search/SearchModal.svelte')).default;
        const position = fromPosition(mapContext.getMap().camera().position()) as GeoLocation;
        const anchorView = event.object as View;
        return showPopover({
            vertPos: VerticalPosition.ALIGN_TOP,
            horizPos: HorizontalPosition.ALIGN_LEFT,
            view: SearchModal,
            anchor: anchorView,
            props: {
                width: Utils.layout.toDeviceIndependentPixels(anchorView.getMeasuredWidth()),
                position,
                rankMode: 'journey'
            }
        });
    }
    // the row after a lone first point: searching it adds the other end, no need to tap the map
    async function searchSecondPoint(event) {
        try {
            const result = await pickPlace(event);
            if (result) {
                const [lon, lat] = result.geometry.coordinates;
                const metaData = { ...result, name: result.title };
                if (waypoints.getItem(0)?.properties.isStop) {
                    addInternalStartPoint({ lat, lon }, metaData);
                } else {
                    addInternalStopPoint({ lat, lon }, metaData);
                }
            }
        } catch (error) {
            showError(error);
        }
    }
    async function openSearchFromItem(event, item: WayPoint) {
        try {
            const result = await pickPlace(event);
            if (result) {
                const id = Date.now() + '';
                const toAdd: ItemFeature = {
                    type: 'Feature',
                    properties: {
                        id,
                        ...result,
                        name: result.title
                    },
                    geometry: result.geometry
                };
                const index = waypoints.findIndex((d) => d.properties.id === item.properties.id);
                if (index >= 0) {
                    const index2 = features.findIndex((d) => d.properties.id === item.properties.id);
                    toAdd.properties.isStart = features[index2].properties.isStart;
                    toAdd.properties.isStop = features[index2].properties.isStop;

                    features.splice(index2, 1, toAdd as any);
                    waypoints.splice(index, 1, toAdd as any);
                    updateWayPointLines();
                    setLayerGeoJSONString();
                }
            }
        } catch (error) {
            showError(error);
        }
    }
    let collectionView: NativeViewElementNode<CollectionView>;
    function refreshCollectionView() {
        collectionView?.nativeView.refreshVisibleItems();
    }
    onThemeChanged((theme: Themes) => {
        refreshCollectionView();
    });

    function profileLabel(id: string) {
        switch (id) {
            case 'auto':
                return lc('car');
            case 'motorcycle':
                return lc('motorcycle');
            case 'pedestrian':
                return lc('walk');
            default:
                return lc('bicycle');
        }
    }

    // the short names the option pills carry
    const OPTION_LABELS = {
        use_highways: 'highways',
        use_tolls: 'tolls',
        use_roads: 'roads',
        use_hills: 'hills',
        non_network_penalty: 'off_network',
        weight: 'weight',
        avoid_bad_surfaces: 'surfaces',
        driveway_factor: 'driveways',
        step_penalty: 'steps'
    };

    const profiles = Object.keys(Profiles).map((k) => ({
        ...Profiles[k],
        fontFamily: Profiles[k].fontFamily ? $fonts[Profiles[k].fontFamily] : undefined,
        id: k
    }));
</script>

<stacklayout bind:this={topLayout} {...$$restProps} style="z-index:1000;" class="directionsPanel" translateY={currentTranslationY} ios:iosIgnoreSafeArea={false} on:layoutChanged={onLayoutChanged}>
    {#if loaded}
        <gridlayout
            bind:this={gridLayout}
            accessibilityHidden={panelState !== 'expanded'}
            columns={`*,${48 * $fontScaleMaxed}`}
            isUserInteractionEnabled={panelState === 'expanded'}
            padding="0 4 8 4"
            rows="56,auto,auto,auto"
            on:tap={() => {}}>
            <IconButton color={buttonsColor} horizontalAlignment="left" text="mdi-arrow-left" verticalAlignment="middle" on:tap={() => cancel()} />
            <!-- the selected profile names itself; the others stay icons to fit one row -->
            <stacklayout colSpan={2} horizontalAlignment="center" orientation="horizontal" verticalAlignment="middle">
                {#each profiles as profileBtn}
                    <Pill
                        icon={profileBtn.icon}
                        iconFontFamily={profileBtn.fontFamily}
                        selected={!activeMode && profile === profileBtn.id}
                        on:tap={() => {
                            activeMode = null;
                            setProfile(profileBtn.id);
                        }}
                        on:longPress={(event) => showProfileSettings(profileBtn.id, event)} />
                {/each}
                {#each modes as mode (mode.id)}
                    <Pill icon={mode.icon} selected={activeMode === mode} on:tap={() => (activeMode = mode)} />
                {/each}
            </stacklayout>
            <gridlayout colSpan={2} columns="*,auto,auto,auto,auto" margin="4 5 0 8" row={3}>
                {#if !activeMode}
                    <Pill col={1} icon="mdi-undo" isEnabled={canUndo && !loading} marginLeft={6} opacity={canUndo ? 1 : 0.4} on:tap={undoRoute} />
                    <Pill col={2} icon="mdi-redo" isEnabled={canRedo && !loading} marginLeft={6} opacity={canRedo ? 1 : 0.4} on:tap={redoRoute} />
                {/if}
                {#if !activeMode}
                    <Pill col={3} icon="mdi-dots-vertical" marginLeft={6} on:tap={showMoreOptions} />
                {:else if $modeHistoryItems?.length > 0}
                    <Pill col={3} icon="mdi-history" marginLeft={6} on:tap={() => activeMode.history.show()} />
                {/if}
                <Pill col={4} icon={expanded ? 'mdi-chevron-up' : 'mdi-chevron-down'} on:tap={onExpandedChevron} />
                <Pill
                    horizontalAlignment="stretch"
                    isEnabled={nbWayPoints > 1 && !loading}
                    label={loading ? null : lc('get_route')}
                    margin={0}
                    opacity={nbWayPoints > 1 ? 1 : 0.4}
                    primary={true}
                    on:tap={() => (activeMode ? computeMode() : computeRoutes())}
                    on:longPress={() => !activeMode && computeRoutes(true)} />
                <activityindicator busy={true} color={isEInk ? 'white' : colorOnPrimary} height={28} visibility={loading ? 'visible' : 'hidden'} width={28} />
            </gridlayout>
            <collectionview
                bind:this={collectionView}
                animateItemUpdate={true}
                colSpan={2}
                height={COLLECTIONVIEW_HEIGHT * $fontScaleMaxed}
                itemIdGenerator={(item, i) => item.properties.id}
                items={waypoints}
                paddingRight={40}
                reorderEnabled={true}
                reorderLongPressEnabled={true}
                row={1}
                rowHeight={50 * $fontScaleMaxed}
                on:itemReorderStarting={onItemReorderStarting}
                on:itemReordered={onItemReordered}>
                <Template let:item>
                    <canvaslabel color={buttonsColor} paddingLeft={10}>
                        <cspan
                            fontFamily={$fonts.mdi}
                            fontSize={14 * $fontScaleMaxed}
                            paddingTop={-2}
                            text="mdi-dots-vertical"
                            verticalAlignment="top"
                            visibility={item.properties.isStart ? 'hidden' : 'visible'} />
                        <cspan
                            fontFamily={$fonts.mdi}
                            fontSize={14 * $fontScaleMaxed}
                            paddingBottom={-2}
                            text="mdi-dots-vertical"
                            verticalAlignment="bottom"
                            visibility={item.properties.isStop ? 'hidden' : 'visible'} />
                        <cspan
                            color={isEInk ? buttonsColor : item.properties.isStop ? colorError : item.properties.isStart ? colorPrimary : colorOnSurfaceVariant}
                            fontFamily={$fonts.mdi}
                            fontSize={18 * $fontScaleMaxed}
                            text={item.properties.isStop ? 'mdi-map-marker' : item.properties.isStart ? 'mdi-circle-slice-8' : 'mdi-circle-small'}
                            verticalAlignment="middle" />

                        <gridlayout
                            backgroundColor={isEInk ? 'white' : colorSurfaceFill}
                            borderColor={isEInk ? 'black' : colorHairline}
                            borderRadius={21 * $fontScaleMaxed}
                            borderWidth={1}
                            columns=" *,auto,auto"
                            height={42 * $fontScaleMaxed}
                            margin="0 0 0 30"
                            on:tap={(event) => openSearchFromItem(event, item)}>
                            <label
                                class="ignoreA11yFontScale"
                                color={buttonsColor}
                                fontSize={15 * $fontScaleMaxed}
                                lineBreak="end"
                                marginLeft={15}
                                maxLines={1}
                                text={formatter.getItemTitle(item)}
                                verticalTextAlignment="center" />
                            <IconButton col={1} color={buttonsColor} isSelected={item.properties.showOnMap} small={true} text="mdi-map" on:tap={() => toggleWayPointShowOnMap(item)} />
                            <IconButton col={2} color={buttonsColor} small={true} text="mdi-delete" on:tap={() => clearWayPoint(item)} />
                        </gridlayout>
                    </canvaslabel>
                </Template>
            </collectionview>
            <canvaslabel
                colSpan={2}
                color={buttonsColor}
                height={50 * $fontScaleMaxed}
                marginTop={50 * $fontScaleMaxed}
                paddingLeft={10}
                row={1}
                verticalAlignment="top"
                visibility={nbWayPoints === 1 ? 'visible' : 'collapse'}>
                <cspan fontFamily={$fonts.mdi} fontSize={14 * $fontScaleMaxed} paddingTop={-2} text="mdi-dots-vertical" verticalAlignment="top" />
                <cspan color={isEInk ? buttonsColor : colorError} fontFamily={$fonts.mdi} fontSize={18 * $fontScaleMaxed} text="mdi-map-marker" verticalAlignment="middle" />
                <gridlayout
                    backgroundColor={isEInk ? 'white' : colorSurfaceFill}
                    borderColor={isEInk ? 'black' : colorHairline}
                    borderRadius={21 * $fontScaleMaxed}
                    borderWidth={1}
                    height={42 * $fontScaleMaxed}
                    margin="0 40 0 30"
                    on:tap={searchSecondPoint}>
                    <label
                        class="ignoreA11yFontScale"
                        color={colorOnSurfaceVariant}
                        fontSize={15 * $fontScaleMaxed}
                        lineBreak="end"
                        marginLeft={15}
                        maxLines={1}
                        text={lc('search_destination')}
                        verticalTextAlignment="center" />
                </gridlayout>
            </canvaslabel>
            <IconButton
                col={1}
                color={buttonsColor}
                height={40}
                horizontalAlignment="right"
                isEnabled={nbWayPoints > 1}
                maxFontScale={1}
                row={1}
                text="mdi-swap-vertical"
                on:tap={() => reversePoints()} />
            <gridlayout colSpan={2} columns="*,auto" row={2} visibility={showOptions ? 'visible' : 'collapse'}>
                <scrollview orientation="horizontal" scrollBarIndicatorVisible={false}>
                    <stacklayout id="directionsbuttons" orientation="horizontal" paddingLeft={4}>
                        {#if activeMode}
                            {#if modeOptions}
                                <svelte:component this={modeOptions} />
                            {/if}
                        {:else if profile === 'auto' || profile === 'motorcycle'}
                            <Pill
                                color={valhallaSettingColor('use_highways', profile, profileCostingOptions, buttonsColor)}
                                icon={valhallaSettingIcon['use_highways']}
                                label={lc(OPTION_LABELS['use_highways'])}
                                on:tap={() => switchValhallaSetting('use_highways')}
                                on:longPress={(event) => setSliderCostingOptions('use_highways', event)} />

                            <Pill
                                color={valhallaSettingColor('use_tolls', profile, profileCostingOptions, buttonsColor)}
                                icon={valhallaSettingIcon['use_tolls']}
                                label={lc(OPTION_LABELS['use_tolls'])}
                                on:tap={() => switchValhallaSetting('use_tolls')}
                                on:longPress={(event) => setSliderCostingOptions('use_tolls', event)} />
                        {/if}
                        {#if profile === 'bicycle'}
                            <Pill
                                color={valhallaSettingColor('use_roads', profile, profileCostingOptions, buttonsColor)}
                                icon={valhallaSettingIcon['use_roads']}
                                label={lc(OPTION_LABELS['use_roads'])}
                                on:tap={() => switchValhallaSetting('use_roads')}
                                on:longPress={(event) => setSliderCostingOptions('use_roads', event)} />
                            <Pill
                                color={valhallaSettingColor('use_hills', profile, profileCostingOptions, buttonsColor)}
                                icon={valhallaSettingIcon['use_hills']}
                                label={lc(OPTION_LABELS['use_hills'])}
                                on:tap={() => switchValhallaSetting('use_hills')}
                                on:longPress={(event) => setSliderCostingOptions('use_hills', event)} />
                            <Pill
                                color={valhallaSettingColor('non_network_penalty', profile, profileCostingOptions, buttonsColor)}
                                icon={valhallaSettingIcon['non_network_penalty']}
                                label={lc(OPTION_LABELS['non_network_penalty'])}
                                on:tap={() => switchValhallaSetting('non_network_penalty')}
                                on:longPress={(event) => setSliderCostingOptions('non_network_penalty', event)} />
                            <Pill
                                color={valhallaSettingColor('weight', profile, profileCostingOptions, buttonsColor)}
                                icon={valhallaSettingIcon['weight']}
                                label={lc(OPTION_LABELS['weight'])}
                                on:tap={() => switchValhallaSetting('weight')}
                                on:longPress={(event) => setSliderCostingOptions('weight', event)} />
                            <Pill
                                color={valhallaSettingColor('avoid_bad_surfaces', profile, profileCostingOptions, buttonsColor)}
                                icon={valhallaSettingIcon['avoid_bad_surfaces']}
                                label={lc(OPTION_LABELS['avoid_bad_surfaces'])}
                                on:tap={() => switchValhallaSetting('avoid_bad_surfaces')}
                                on:longPress={(event) => setSliderCostingOptions('avoid_bad_surfaces', event)} />
                            <!-- <IconButton col={5} text={bicycleTypeIcon(bicycle_type)} isVisible={profile === 'bicycle'} color="white" on:tap={() => switchValhallaSetting('bicycle_type')} /> -->
                        {/if}
                        {#if profile === 'pedestrian'}
                            <Pill
                                color={valhallaSettingColor('driveway_factor', profile, profileCostingOptions, buttonsColor)}
                                icon={valhallaSettingIcon['driveway_factor']}
                                label={lc(OPTION_LABELS['driveway_factor'])}
                                on:tap={() => switchValhallaSetting('driveway_factor')}
                                on:longPress={(event) => setSliderCostingOptions('driveway_factor', event)} />
                            <Pill
                                color={valhallaSettingColor('use_hills', profile, profileCostingOptions, buttonsColor)}
                                icon={valhallaSettingIcon['use_hills']}
                                label={lc(OPTION_LABELS['use_hills'])}
                                on:tap={() => switchValhallaSetting('use_hills')}
                                on:longPress={(event) => setSliderCostingOptions('use_hills', event)} />
                            <Pill
                                color={valhallaSettingColor('weight', profile, profileCostingOptions, buttonsColor)}
                                icon={valhallaSettingIcon['weight']}
                                label={lc(OPTION_LABELS['weight'])}
                                on:tap={() => switchValhallaSetting('weight')}
                                on:longPress={(event) => setSliderCostingOptions('weight', event)} />
                            <Pill
                                color={valhallaSettingColor('step_penalty', profile, profileCostingOptions, buttonsColor)}
                                icon={valhallaSettingIcon['step_penalty']}
                                label={lc(OPTION_LABELS['step_penalty'])}
                                on:tap={() => switchValhallaSetting('step_penalty')}
                                on:longPress={(event) => setSliderCostingOptions('step_penalty', event)} />
                        {/if}
                        {#if !activeMode}
                            <Pill icon="mdi-timer-outline" label={lc('shortest')} selected={costingOptions.shortest} on:tap={() => (costingOptions.shortest = !costingOptions.shortest)} />
                            <Pill icon="mdi-arrow-decision" label={lc('alternatives')} selected={computeMultiple} on:tap={() => (computeMultiple = !computeMultiple)} />
                        {/if}
                    </stacklayout>
                </scrollview>
            </gridlayout>
        </gridlayout>
        <!-- the grabber of the expanded panel, and all that remains of it once collapsed -->
        <gridlayout
            accessibilityLabel={lc('directions_expand')}
            accessibilityRole={AccessibilityRole.Button}
            columns="*,auto"
            height={panelState === 'collapsed' ? stripHeight + stripCap : GRABBER_HEIGHT}
            ios:iosIgnoreSafeArea={true}
            isEnabled={!loading}
            rows="auto,*"
            on:tap={onStripTap}
            on:swipe={onStripSwipe}>
            <absolutelayout backgroundColor={isEInk ? 'black' : colorOutline} borderRadius={2} colSpan={2} height={4} horizontalAlignment="center" marginTop={panelState === 'collapsed' ? stripCap + 1 : 6} opacity={0.6} width={32} />
            <label
                class="ignoreA11yFontScale"
                color={buttonsColor}
                fontSize={15 * $fontScaleMaxed}
                lineBreak="end"
                marginLeft={16}
                maxLines={1}
                row={1}
                verticalTextAlignment="center"
                visibility={panelState === 'collapsed' ? 'visible' : 'hidden'}>
                <span fontFamily={summary.fontFamily ?? $fonts.mdi} fontSize={18 * $fontScaleMaxed} text={summary.icon + '  '} />
                <span text={summary.text} />
            </label>
            <label
                class="ignoreA11yFontScale"
                col={1}
                color={buttonsColor}
                fontFamily={$fonts.mdi}
                fontSize={20 * $fontScaleMaxed}
                marginRight={16}
                row={1}
                text="mdi-chevron-down"
                verticalTextAlignment="center"
                visibility={panelState === 'collapsed' ? 'visible' : 'hidden'} />
        </gridlayout>
    {/if}
</stacklayout>
