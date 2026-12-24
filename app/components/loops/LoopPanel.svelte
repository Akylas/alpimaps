<script lang="ts">
    // The panel to ask loops of a given length from a place (offline only, the `round_trip` action of Valhalla): a panel hanging from the top of the
    // screen like the directions one, with the profile, the start, the approach and the length, the climb and the direction wanted. The loops found are
    // drawn on the map, and `LoopResultPager` shows them as cards.
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { ApplicationSettings, type GridLayout, Utils } from '@nativescript/core';
    import { showError } from '@shared/utils/showError';
    import type { Feature, Point } from 'geojson';
    import { onDestroy } from 'svelte';
    import { get } from 'svelte/store';
    import { DirectionsRouteLayer, type DirectionsRouteLayerHooks } from '~/components/directions/routeLayer';
    import { profileChoices, profileSettingValues } from '~/components/directions/profileOptions';
    import { showProfileSettingsPopover } from '~/components/directions/directionsPopovers';
    import { type ActivityTypes, type BicycleType, type PedestrianType, buildCostingOptions, buildRouteItem } from '~/components/directions/routeCosting';
    import { wayPointLines, wayPointsFromPlaces } from '~/components/directions/wayPoints';
    import Button from '~/components/ui/Button.svelte';
    import ChoiceBar from '~/components/ui/ChoiceBar.svelte';
    import OptionChip from '~/components/ui/OptionChip.svelte';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import Surface from '~/components/ui/Surface.svelte';
    import { findApproach } from '~/features/loops/loopApproach';
    import { type Loop, type LoopProfile, buildLoopRequest } from '~/features/loops/loopRequest';
    import { loopCostingOverrides } from '~/features/loops/loopCosting';
    import { LOOP_GAIN_RANGE, LOOP_LENGTH_RANGE, clampLength, defaultLength, nextHeading } from '~/features/loops/loopSettings';
    import { loopLens, loopPanelOpen, type LoopAnalysis, type LoopResults, loopResults } from '~/features/loops/loopStore';
    import { lensSegments } from '~/features/loops/loopLens';
    import { loopScore, scoreColor, withAlpha } from '~/features/loops/loopScore';
    import { shareItem } from '~/mapModules/itemActions';
    import type { View } from '@nativescript/core';
    import { surfaceColors } from '~/utils/routing';
    import { lc } from '~/helpers/locale';
    import { isEInk } from '~/helpers/theme';
    import { type MapClickData, ClickType, getMapContext } from '~/mapModules/MapModule';
    import { packageService } from '~/services/PackageService';
    import { type MapPos, boundsOfPositions } from '~/utils/geo';
    import { type ValhallaProfile, defaultProfileCostingOptions, getSavedProfile, removeSavedProfile, savedProfile } from '~/utils/routing';
    import { showSliderPopover, showSnack } from '~/utils/ui';
    import { fontScaleMaxed } from '~/variables';

    const mapContext = getMapContext();
    const LOOP_PROFILES: LoopProfile[] = ['pedestrian', 'bicycle'];
    const SETTING_PROFILE = 'loop_profile';
    /** the loops that are not the one shown let the map through */
    const ALPHA_OTHER_LOOP = 0.55;
    /** the panel's bottom and the map's 10 of room under it */
    const PANEL_ROOM = 10;

    export let translationY = 0;
    export let visible = false;

    let loaded = false;
    let loading = false;
    let currentTranslationY = -440;
    let panelSurface: Surface;
    let gridLayout: NativeViewElementNode<GridLayout>;

    let profile: LoopProfile = LOOP_PROFILES.includes(ApplicationSettings.getString(SETTING_PROFILE) as LoopProfile) ? (ApplicationSettings.getString(SETTING_PROFILE) as LoopProfile) : 'pedestrian';
    // the same activity and settings as the route planner: a loop follows the way the user walks or rides
    let bicycleType = ApplicationSettings.getString('bicycle_type', 'normal') as BicycleType;
    let pedestrianType = ApplicationSettings.getString('pedestrian_type', 'normal') as PedestrianType;
    const activityTypes = (): ActivityTypes => ({ pedestrian: pedestrianType, bicycle: bicycleType });
    let profileCostingOptions = {
        pedestrian: getSavedProfile('pedestrian', 'default', { ...defaultProfileCostingOptions.pedestrian }),
        bicycle: getSavedProfile('bicycle', 'default', { ...defaultProfileCostingOptions.bicycle })
    };

    let start: MapPos = null;
    let startName = '';
    // auto: from the edge of town when the start is in one. pick: from a place chosen on the map.
    type ApproachMode = 'none' | 'auto' | 'pick';
    let approachMode: ApproachMode = 'auto';
    /** the place picked on the map where the person is when the loop starts elsewhere */
    let approach: MapPos = null;
    /** what the loops found start from: the way out of the town the auto approach found, and where the person goes from */
    let runStart: MapPos = null;
    let runApproach: MapPos = null;
    /** the costing the loops were found with: a loop chosen as a route reroutes with it */
    let runCostingOptions: object = null;
    let picking = false;
    let length = defaultLength(profile);
    let gainTarget = 0;
    let heading: number | undefined;
    let avoidDefects = true;
    let seed = 1;
    let searched = false;

    $: length = clampLength(profile, ApplicationSettings.getNumber(`loop_length_${profile}`, defaultLength(profile)));
    $: activity = profile === 'bicycle' ? bicycleType : pedestrianType;

    const routeLayerHooks: DirectionsRouteLayerHooks = {
        onFeatureClick(event) {
            const info = mapContext.featureClickData(event);
            const results = get(loopResults);
            const index = results?.loops.findIndex((loop) => `loop-${loop.rank}` === info.featureData?.id) ?? -1;
            if (index >= 0) {
                focusLoop(index);
                event.consumed = true;
            }
        },
        onLayerBuilt() {}
    };
    const routeLayer = new DirectionsRouteLayer(mapContext, routeLayerHooks, 'loops');
    onDestroy(() => routeLayer.destroy());
    const unsubscribe = loopResults.subscribe((results) => results && drawLoops());
    onDestroy(unsubscribe);

    export async function open({ name, start: position }: { start: MapPos; name?: string }) {
        try {
            if (!packageService.offlineRoutingSearchService()) {
                showSnack({ message: lc('loop_no_routing') });
                return;
            }
            await mapContext.mapModules.directionsPanel?.cancel?.(false);
            // the sheet of the place the menu was opened on would sit over the pager
            mapContext.unselectItem();
            start = position;
            startName = name ?? '';
            approach = null;
            runStart = null;
            runApproach = null;
            picking = false;
            searched = false;
            seed = 1;
            clearLoops();
            await loadView();
            await slide(0);
            visible = true;
            drawMarkers();
            syncInsets();
            mapContext.zoomToItem({ item: { properties: {}, geometry: { type: 'Point', coordinates: [position.lon, position.lat] } }, minZoom: 12, followInsets: true });
        } catch (error) {
            showError(error);
        }
    }

    const loadedListeners: (() => void)[] = [];
    async function loadView() {
        if (!loaded) {
            await new Promise<void>((resolve) => {
                loadedListeners.push(resolve);
                loaded = true;
            });
        }
    }
    $: loopPanelOpen.set(visible);
    $: gridLayout && loadedListeners.splice(0).forEach((listener) => listener());

    export async function cancel(unselect = true) {
        picking = false;
        visible = false;
        // nothing is left on the map: not the loops, not the markers of the start
        analysisRun++;
        drawnLoops = null;
        loopResults.set(null);
        start = runStart = runApproach = null;
        routeLayer.clear();
        mapContext.setFocusInset('loops', null);
        translationY = 0;
        if (unselect) {
            mapContext.unselectItem();
        }
        if (loaded) {
            await slide(-panelHeight());
        }
    }

    function panelHeight() {
        return Utils.layout.toDeviceIndependentPixels(panelSurface?.getView()?.getMeasuredHeight() ?? 0);
    }
    async function slide(y: number) {
        const view = panelSurface?.getView();
        if (!view) {
            return;
        }
        view.cancelAllAnimations();
        try {
            await view.animate({ target: view, translate: { x: 0, y }, duration: isEInk ? 0 : 200 });
        } catch (error) {
            // the animation of a slide that another one cut short
            return;
        }
        view.translateY = y;
        currentTranslationY = y;
    }
    // the map keeps its focus under the panel: its bottom, and the room the map's buttons need
    function syncInsets() {
        if (!visible) {
            return;
        }
        translationY = panelHeight() + PANEL_ROOM;
        mapContext.setFocusInset('loops', { top: translationY });
    }

    // while the panel is on, a long press is where the person is (the menu of the point would offer the route planner) and a tap too when it is asked for
    export function onMapClicked(event: { data: MapClickData }) {
        if (!visible) {
            return;
        }
        const { clickType, position } = event.data;
        if (clickType === ClickType.LONG || (picking && clickType === ClickType.SINGLE)) {
            approachMode = 'pick';
            setApproach(position);
        }
        // a tap selects nothing: the sheet of a place would sit over the loops
        return true;
    }
    // the same for a tap on a place of the map: while the panel is on, the map is for the loops
    export function onVectorTileClicked() {
        return visible || undefined;
    }
    export function onVectorElementClicked() {
        return visible || undefined;
    }
    export function onVectorTileElementClicked() {
        return visible || undefined;
    }

    function setApproach(position: MapPos) {
        approach = position;
        picking = false;
        runStart = runApproach = null;
        drawMarkers();
    }
    function clearApproach() {
        approach = null;
        picking = approachMode === 'pick';
        runStart = runApproach = null;
        drawMarkers();
    }
    // the chip turns: from the edge of town, from a place picked on the map, no approach
    function nextApproachMode() {
        approach = null;
        picking = false;
        if (approachMode === 'auto') {
            approachMode = 'pick';
            picking = true;
            showSnack({ message: lc('loop_approach_pick') });
        } else {
            approachMode = approachMode === 'pick' ? 'none' : 'auto';
        }
        runStart = runApproach = null;
        drawMarkers();
    }

    function saveSettingsOf(profileId: LoopProfile) {
        savedProfile(profileId as ValhallaProfile, 'default', profileCostingOptions[profileId]);
    }
    function setProfile(value: string | number) {
        profile = value as LoopProfile;
        ApplicationSettings.setString(SETTING_PROFILE, profile);
        avoidDefects = profile === 'bicycle';
        gainTarget = 0;
        heading = undefined;
        profileCostingOptions = profileCostingOptions;
    }
    async function showProfileSettings(event) {
        try {
            const profileId = profile;
            await showProfileSettingsPopover({
                anchor: event.object,
                profileId,
                activity,
                onActivity: (value: string) => {
                    if (profileId === 'bicycle') {
                        bicycleType = value as BicycleType;
                        ApplicationSettings.setString('bicycle_type', bicycleType);
                    } else {
                        pedestrianType = value as PedestrianType;
                        ApplicationSettings.setString('pedestrian_type', pedestrianType);
                    }
                },
                getValues: (key: string) => profileSettingValues(profileId, profileCostingOptions[profileId], key, activityTypes()),
                setValue: (key: string, value: number | boolean | null) => {
                    if (value === null) {
                        delete profileCostingOptions[profileId][key];
                    } else {
                        profileCostingOptions[profileId][key] = value;
                    }
                    profileCostingOptions = profileCostingOptions;
                    saveSettingsOf(profileId);
                },
                onResetAll: () => {
                    profileCostingOptions[profileId] = { ...defaultProfileCostingOptions[profileId] };
                    removeSavedProfile(profileId as ValhallaProfile, 'default');
                }
            });
        } catch (error) {
            showError(error);
        }
    }

    async function askLength(event) {
        const { max, min } = LOOP_LENGTH_RANGE[profile];
        await showSliderPopover({
            anchor: event.object,
            min,
            max,
            step: 1,
            value: length,
            defaultValue: defaultLength(profile),
            formatter: (end) => `${end} km`,
            valueFormatter: (current) => `${Math.round(current)} km`,
            onChange: (value) => {
                length = clampLength(profile, Math.round(value));
                ApplicationSettings.setNumber(`loop_length_${profile}`, length);
            }
        });
    }
    async function askGain(event) {
        await showSliderPopover({
            anchor: event.object,
            min: LOOP_GAIN_RANGE.min,
            max: LOOP_GAIN_RANGE.max,
            step: LOOP_GAIN_RANGE.step,
            value: gainTarget,
            defaultValue: 0,
            formatter: (end) => (end === LOOP_GAIN_RANGE.min ? lc('loop_climb_any') : `${end} m`),
            valueFormatter: (current) => (current ? `${Math.round(current)} m` : lc('loop_climb_any')),
            onChange: (value) => (gainTarget = Math.round(value))
        });
    }

    const HEADING_NAMES = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    $: headingLabel = heading === undefined ? lc('loop_direction_any') : HEADING_NAMES[Math.round(heading / 45) % 8];

    async function generate(otherLoops = false) {
        if (loading || !start) {
            return;
        }
        loading = true;
        analysisRun++;
        try {
            seed = otherLoops ? seed + 1 : seed;
            const costingOptions = buildCostingOptions(
                profile as ValhallaProfile,
                activityTypes(),
                {},
                profileCostingOptions[profile],
                loopCostingOverrides({ profile, activity, gainTarget, length })
            );
            runCostingOptions = costingOptions;
            ({ approach: runApproach, start: runStart } = await resolveApproach(costingOptions));
            const request = buildLoopRequest({
                start: runStart,
                approach: runApproach ?? undefined,
                profile,
                costingOptions,
                options: { length, candidates: 6, seed, gainTarget, heading, avoidDefects }
            });
            const answer = await packageService.roundTrip(request);
            searched = true;
            if (!answer?.loops.length) {
                loopResults.set(null);
                clearLoops();
                showSnack({ message: lc('loop_none_found') });
                return;
            }
            const results: LoopResults = { loops: answer.loops, focused: 0, profile, activity, asked: length, gainTarget, warnings: answer.warnings, analysis: {} };
            loopResults.set(results);
            fitLoops(answer.loops);
            // the card and the sheet of a loop have its profile and surfaces: read them while the loops are looked at
            analyzeLoops(results);
        } catch (error) {
            showError(error);
        } finally {
            loading = false;
        }
    }

    let analysisRun = 0;
    /** One loop after the other, the best first: each lands on its card as it is read. A newer search drops what is still being read. */
    async function analyzeLoops(results: LoopResults) {
        const run = ++analysisRun;
        for (const loop of results.loops) {
            const analysis = await analyzeLoop(loop, results.profile);
            const current = get(loopResults);
            if (run !== analysisRun || !current) {
                return;
            }
            loopResults.set({ ...current, analysis: { ...current.analysis, [loop.rank]: analysis } });
        }
    }
    async function analyzeLoop(loop: Loop, loopProfile: LoopProfile): Promise<LoopAnalysis> {
        const analysis: LoopAnalysis = {};
        try {
            analysis.profile = (await packageService.getElevationProfile(null, loop.positions)) ?? undefined;
            analysis.stats = await packageService.fetchStats({ positions: loop.positions, route: { totalDistance: loop.lengthKm * 1000 }, profile: loopProfile as ValhallaProfile });
        } catch (error) {
            // a loop with no profile or no surfaces is still a loop
            DEV_LOG && console.error('loop analysis', loop.rank, error);
        }
        return analysis;
    }

    /** Where the loop starts and where the person is: the same place, unless an approach says otherwise. */
    async function resolveApproach(costingOptions: object): Promise<{ start: MapPos; approach: MapPos | null }> {
        if (approachMode === 'pick' && approach) {
            return { start, approach };
        }
        if (approachMode === 'auto') {
            const found = await findApproach({ start, profile, costingOptions, lengthKm: length });
            if (found) {
                showSnack({ message: lc('loop_approach_found', found.km.toFixed(1)) });
                return { start: found.position, approach: start };
            }
        }
        return { start, approach: null };
    }

    export function focusLoop(index: number) {
        const results = get(loopResults);
        if (results && index !== results.focused) {
            loopResults.set({ ...results, focused: index });
        }
    }
    function clearLoops() {
        drawnLoops = null;
        loopResults.set(null);
        routeLayer.clear();
        drawMarkers();
    }
    function fitLoops(loops: Loop[]) {
        const bounds = boundsOfPositions(loops.flatMap((loop) => loop.positions));
        mapContext.zoomToItem({ item: { properties: { zoomBounds: bounds } }, forceZoomOut: true, followInsets: true });
    }

    /** A loop as a route item: what the map draws, and what the sheet of a route shows when it is selected. */
    function loopItem(loop: Loop, results: LoopResults, focused: boolean) {
        const from = runStart ?? start;
        // the colour of its rank: the one of its badge on the card
        const rankColor = scoreColor(loopScore(loop, { gainTarget: results.gainTarget }));
        const waypoints = wayPointsFromPlaces([{ name: startName, position: from }, ...(loop.turnaround ? [{ name: '', position: loop.turnaround }] : []), { name: startName, position: from }]);
        const item = buildRouteItem({
            activity: activityTypes(),
            name: lc('loop_card_title', loop.rank),
            positions: loop.positions,
            profile: results.profile as ValhallaProfile,
            route: {
                route: { costing_options: runCostingOptions, waypoints: waypoints as any, totalTime: loop.timeSeconds, totalDistance: loop.lengthKm * 1000 },
                instructions: [],
                stats: results.analysis[loop.rank]?.stats,
                profile: results.analysis[loop.rank]?.profile
            },
            style: { color: focused ? rankColor : withAlpha(rankColor, ALPHA_OTHER_LOOP) }
        });
        // each loop knows its rank: a click on its line finds it again
        item.properties.id = `loop-${loop.rank}`;
        return item;
    }

    /** The focused loop on top in the colour of a route, the others grey underneath. */
    let drawnLoops: Loop[] = null;
    let drawnFocus = -1;
    let drawnLens: string = null;
    let drawnAnalysis: LoopAnalysis = null;
    function drawLoops() {
        const results = get(loopResults);
        const lens = get(loopLens);
        const analysis = results?.analysis[results.loops[results.focused]?.rank];
        // the analysis of the other loops coming in does not change what the map shows
        if (!results || (results.loops === drawnLoops && results.focused === drawnFocus && lens === drawnLens && analysis === drawnAnalysis)) {
            return;
        }
        drawnLoops = results.loops;
        drawnFocus = results.focused;
        drawnLens = lens;
        drawnAnalysis = analysis;
        const items = results.loops.map((loop, index) => loopItem(loop, results, index === results.focused));
        const focused = items[results.focused];
        // the lens colours the loop shown in pieces, over its line
        const segments = lensSegments(lens, results.loops[results.focused].positions, analysis ?? {}, surfaceColors).map(({ color, positions }, index) => ({
            type: 'Feature' as const,
            properties: { id: `loop-lens-${index}`, class: 'loop-lens', style: { color } },
            geometry: { type: 'LineString' as const, coordinates: positions.map(({ lat, lon }) => [lon, lat]) }
        }));
        routeLayer.setGeoJSON(() => [...markerFeatures(), ...items.filter((item) => item !== focused), focused, ...segments]);
    }
    const unsubscribeLens = loopLens.subscribe(() => drawLoops());
    onDestroy(unsubscribeLens);

    /** A loop as the route it becomes: with its profile and surfaces, and `withInstructions`, the instructions read along it. */
    async function routeOfLoop(loop: Loop, withInstructions: boolean) {
        let results = get(loopResults);
        if (!results.analysis[loop.rank]) {
            // still being read: the route of the loop has its profile and surfaces from the start
            const analysis = await analyzeLoop(loop, results.profile);
            results = { ...get(loopResults), analysis: { ...get(loopResults).analysis, [loop.rank]: analysis } };
        }
        const item = loopItem(loop, results, true);
        if (withInstructions) {
            const instructions = await packageService.computeTrackInstructions({ item, profile: results.profile as ValhallaProfile });
            // the item only reads its instructions from here: a route of the planner has them from its computing
            item._parsedInstructions = instructions ?? [];
        }
        return item;
    }

    /** Add on the card of a loop: the loop is kept as a route, and the panel makes way for it. */
    export async function addLoop(loop: Loop) {
        loading = true;
        try {
            await mapContext.saveItem(await routeOfLoop(loop, true));
        } catch (error) {
            showError(error);
        } finally {
            loading = false;
        }
    }

    /** Share on the card of a loop: the menu of what a route can be shared as, at `anchor`. */
    export async function shareLoop(loop: Loop, anchor: View) {
        try {
            await shareItem(await routeOfLoop(loop, false), anchor);
        } catch (error) {
            showError(error);
        }
    }

    function markerFeatures() {
        const person = runApproach ?? approach;
        const places = [...(person ? [{ name: lc('loop_approach_from'), position: person }] : []), { name: startName, position: runStart ?? start }];
        const points = wayPointsFromPlaces(places);
        // as the crow flies from where the person is to where the loop starts, with the distance
        return person ? [...points, ...wayPointLines(points.filter((point): point is Feature<Point> => point.geometry.type === 'Point'))] : points;
    }
    function drawMarkers() {
        if (start && !get(loopResults)) {
            routeLayer.setGeoJSON(() => markerFeatures());
        }
    }

    // on Android a tap the panel does not use goes through to the map under it. Not on iOS: a tap listener on the panel there takes
    // the touch from the native controls in it
    function swallowTaps(element: { addEventListener(name: string, handler: () => void): void; removeEventListener(name: string, handler: () => void): void }) {
        const swallow = () => {};
        if (__ANDROID__) {
            element.addEventListener('tap', swallow);
        }
        return {
            destroy() {
                if (__ANDROID__) {
                    element.removeEventListener('tap', swallow);
                }
            }
        };
    }

    $: choices = profileChoices({ pedestrian: pedestrianType, bicycle: bicycleType }).filter((choice) => LOOP_PROFILES.some((loopProfile) => loopProfile === choice.value));
    // what the approach is, in words: how it is asked, and that a tap or a long press on the map sets it
    $: approachRowText = approach
        ? `${lc('loop_approach')} · ${lc('loop_approach_from')} ${approach.lat.toFixed(4)}, ${approach.lon.toFixed(4)}`
        : approachMode === 'pick'
          ? lc('loop_approach_pick_hint')
          : approachMode === 'auto'
            ? lc('loop_approach_auto_hint')
            : '';
    $: approachLabel = approachMode === 'auto' ? lc('loop_approach_auto') : approachMode === 'pick' ? (approach ? lc('loop_approach_from') : lc('loop_approach_pick')) : lc('loop_approach_none');
    $: lengthLevel = (length - LOOP_LENGTH_RANGE[profile].min) / (LOOP_LENGTH_RANGE[profile].max - LOOP_LENGTH_RANGE[profile].min);
    $: gainLevel = gainTarget / LOOP_GAIN_RANGE.max;
</script>

{#if loaded}
    <Surface bind:this={panelSurface} {...$$restProps} class="dir-panel" edge="top" kind="sheet" translateY={currentTranslationY} ios:iosIgnoreSafeArea={false} onLayoutChanged={syncInsets}>
        <gridlayout bind:this={gridLayout} columns={`*,${48 * $fontScaleMaxed}`} padding="0 8 4 8" rows="56,auto,auto,auto" use:swallowTaps>
            <gridlayout colSpan={2} columns="auto,*">
                <RoundButton accessibilityLabel={lc('back')} icon="ph-arrow-left" plain={true} size="bar" verticalAlignment="middle" onTap={() => cancel()} />
                <gridlayout col={1} marginLeft={8} verticalAlignment="middle">
                    <ChoiceBar card={false} onChange={setProfile} onSettings={showProfileSettings} options={choices} value={profile} />
                </gridlayout>
            </gridlayout>
            <!-- the place the loop starts from, and the one the person comes from when that is elsewhere -->
            <gridlayout colSpan={2} columns="*,auto" margin="4 0 0 0" row={1} rows="auto,auto">
                <label class="dir-row-text" colSpan={2} lineBreak="end" maxLines={1} text={`${lc('loop_start')} · ${startName}`} />
                <label class="dir-row-text" lineBreak="end" maxLines={1} row={1} text={approachRowText} visibility={approachRowText ? 'visible' : 'collapse'} />
                <RoundButton accessibilityLabel={lc('clear')} col={1} icon="ph-x" plain={true} row={1} size="compact" visibility={approach ? 'visible' : 'collapse'} onTap={clearApproach} />
            </gridlayout>
            <scrollview colSpan={2} margin="4 0 0 0" orientation="horizontal" row={2} scrollBarIndicatorVisible={false}>
                <stacklayout orientation="horizontal">
                    <OptionChip icon="ph-ruler" label={`${length} km`} level={lengthLevel} on={true} onTap={askLength} />
                    <OptionChip icon="ph-mountains" label={gainTarget ? `${gainTarget} m` : lc('loop_climb_any')} level={gainLevel} on={gainTarget > 0} onTap={askGain} />
                    <OptionChip icon="ph-compass" label={headingLabel} on={heading !== undefined} onTap={() => (heading = nextHeading(heading))} />
                    <OptionChip icon="ph-map-pin-line" label={approachLabel} on={approachMode !== 'none'} onTap={nextApproachMode} />
                    {#if profile === 'bicycle'}
                        <OptionChip icon="ph-arrow-u-down-left" label={lc('loop_repair')} on={avoidDefects} onTap={() => (avoidDefects = !avoidDefects)} />
                    {/if}
                </stacklayout>
            </scrollview>
            <gridlayout colSpan={2} columns="*,auto" margin="8 0 0 0" row={3}>
                <Button
                    disabled={loading || !start}
                    horizontalAlignment="stretch"
                    kind="filled"
                    label={loading ? null : searched ? lc('loop_other') : lc('loop_find')}
                    onTap={() => generate(searched)}
                />
                <activityindicator busy={true} height={28} horizontalAlignment="center" verticalAlignment="middle" visibility={loading ? 'visible' : 'hidden'} width={28} />
            </gridlayout>
        </gridlayout>
    </Surface>
{/if}
