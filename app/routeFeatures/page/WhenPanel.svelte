<script lang="ts">
    // when the ride leaves and how: the activity, the departure, picked or from a strip of the departures around it scored
    // for the ride, the pace and the stops. Every change goes up as the route's new analysis
    import { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { pickDateTime } from '@nativescript-community/ui-datetimepicker';
    import type { ScrollView } from '@nativescript/core';
    import { showError } from '@shared/utils/showError';
    import { createEventDispatcher } from '@shared/utils/svelte/ui';
    import { getTimes } from 'suncalc';
    import { nightMoon } from '~/utils/astronomy/moon';
    import { onDestroy, tick } from 'svelte';
    import Chip from '~/components/common/Chip.svelte';
    import Button from '~/components/ui/Button.svelte';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import UiChip from '~/components/ui/Chip.svelte';
    import SettingRow from '~/components/ui/SettingRow.svelte';
    import { classes } from '~/components/ui/classes';
    import { formatTime, lc } from '~/helpers/locale';
    import { isEInk } from '~/helpers/theme';
    import { lensInGreys } from '~/stores/mapStore';
    import type { IItem } from '~/models/Item';
    import { lookingBase, routeAnalysisChanges } from '~/routeFeatures/analysisRunner';
    import { routeCoordinates } from '~/routeFeatures/lens/sections';
    import { type DepartureAssessor, type StripCell, departureStrip, stripScroll } from '~/routeFeatures/page/departureStrip';
    import { routeFeatures, tellDeparture } from '~/routeFeatures/registry';
    import { activityOf } from '~/utils/routeAnalysis/activity';
    import { fixedStart, isSnapshot, resolveStart, routeTimeZone, stampNow } from '~/utils/routeAnalysis/departure';
    import { DEFAULT_PACE, createAnalysis, withActivity, withDeparture, withPace, withRidden, withoutRecording } from '~/utils/routeAnalysis/storage';
    import { timelineSource } from '~/utils/routeAnalysis/timeline';
    import type { Activity, RouteAnalysis } from '~/utils/routeAnalysis/types';
    import { colors, fonts } from '~/variables';

    export let item: IItem;

    const greys = lensInGreys();

    interface $$Events {
        /** `full`: what the whole page reads changed (the activity sets the climbs' preset), not only the times */
        change: { analysis: RouteAnalysis; full?: boolean; /** looked at, not kept: the page shows it and takes it back */ preview?: boolean };
        /** the departure looked at is not taken: the page goes back to the one it had */
        revert: void;
    }
    const dispatch = createEventDispatcher<$$Events>();

    let { colorOnSurface, colorOnSurfaceVariant, colorOutlineVariant, colorPrimaryContainer, colorPrimary, colorSurfaceFill } = $colors;
    $: ({ colorOnSurface, colorOnSurfaceVariant, colorOutlineVariant, colorPrimaryContainer, colorPrimary, colorSurfaceFill } = $colors);

    const ACTIVITIES: { id: string; icon: string; label: string; activity: Omit<Activity, 'origin'> }[] = [
        { id: 'hike', icon: 'mdi-hiking', label: lc('climbs_preset_hiking'), activity: { kind: 'hike', subtype: 'walk' } },
        { id: 'road', icon: 'mdi-bike', label: lc('climbs_preset_road'), activity: { kind: 'bike', subtype: 'road' } },
        { id: 'gravel', icon: 'mdi-bike', label: lc('climbs_preset_gravel'), activity: { kind: 'bike', subtype: 'gravel' } },
        { id: 'mtb', icon: 'mdi-bike', label: lc('climbs_preset_mtb'), activity: { kind: 'bike', subtype: 'mountain' } }
    ];
    const PACE_MIN = 0.8;
    const PACE_MAX = 1.3;
    const STOPS_MAX = 20;
    const SLIDER_SAVE_DELAY = 400;
    /** dp a cell takes in the strip, margins included */
    const STRIP_CELL = 66;
    /** how much of its bar a departure's level fills: longer is better, which no colour has to say */
    const LEVEL_SHARE = { good: 1, fair: 0.6, poor: 0.25, unknown: 0 };
    const SUNSET_COLOR = '#E8832A';
    const DARK_COLOR = '#7F77DD';
    const MOON_COLOR = '#7F77DD';

    // the clock moves the strip on: a departure that was ahead may have gone
    let now = Date.now();
    const clockTimer = setInterval(() => (now = Date.now()), 60000);
    onDestroy(() => clearInterval(clockTimer));

    // while a departure is looked at, the strip is read from what the route had before; `>= 0` is always true: it reruns this when the
    // analysis changed in place
    $: lookedFrom = $routeAnalysisChanges >= 0 ? lookingBase(item) : undefined;
    $: committed = lookedFrom ? lookedFrom.analysis : undefined;
    $: analysis = $routeAnalysisChanges >= 0 ? (committed !== undefined ? committed : (item?.analysis ?? null)) : null;
    // an imported track has no routing profile to tell what it is: the user says. A computed route is what it was routed for
    $: imported = !!item?.properties?.imported;
    $: inputs = (analysis ?? createAnalysis(item.geometry)).inputs;
    $: activity = activityOf(item, analysis);
    // a ride that was done is not planned: it was ridden at the times it was recorded
    $: done = inputs.departure.mode === 'recorded';
    // with its own times, or only the day it was ridden at, which the user said
    $: recording = !!analysis?.recorded;
    // the day a route with no times was ridden: it is read at that time, and the weather of that day can be asked
    async function pickRidden() {
        try {
            const picked = await pickDateTime({ date: new Date(Math.min(chosenAt, Date.now() - 3600000)), maxDate: new Date(), title: lc('when_ridden_pick'), is24Hour: true });
            if (picked) {
                previewAt = null;
                dispatch('change', { analysis: withRidden(analysis, item.geometry, picked.getTime()), full: true });
            }
        } catch (error) {
            showError(error);
        }
    }
    // the ride is a route again (made-up times in a GPX, say): what was recorded and pinned for it goes
    function planRoute() {
        dispatch('change', { analysis: withoutRecording(analysis, item.geometry), full: true });
    }
    $: [lon, lat] = routeCoordinates(item.geometry)[0] ?? [0, 0];
    $: chosenAt = resolveStart(inputs.departure, now);
    // the strip keeps its window when another departure is chosen in it, so the choice moves along the strip: it is
    // set again only when the departure is off it (picked in the dialog, or `now` going by)
    const STRIP_STEP = 30 * 60000;
    const STRIP_SPAN = 3 * 3600000;
    let anchorAt: number = null;
    // (never while one is looked at: the strip it is looked at in must stay)
    $: if (previewAt === null && (anchorAt === null || Math.abs(chosenAt - anchorAt) > STRIP_SPAN || (chosenAt - anchorAt) % STRIP_STEP !== 0)) {
        anchorAt = chosenAt;
    }
    // what each feature says of the ride leaving at a time, by the ids of its marks, which are the feature's own
    $: departureFeatures = $routeFeatures.filter((feature) => feature.departure);
    $: assessors = departureFeatures.map(
        (feature): DepartureAssessor =>
            (at) => {
                const assessment = feature.departure.assess({ item, analysis, at, now: stripNow });
                return assessment && { ...assessment, indicators: assessment.indicators.map((id) => `${feature.id}.${id}`) };
            }
    );
    // a plan kept at its own time is looked at in its own day: nothing in the strip is gone, whatever the clock says
    $: kept = !!inputs.departure.keepPast;
    $: stripNow = kept ? 0 : now;
    $: cells = departureStrip({ chosenAt, anchorAt, now: stripNow, source: timelineSource(item), inputs, lat, lon, assessors });
    $: uncovered = cells.some((cell) => cell.uncovered);
    // the glyph and colour of each mark of a departure: the features', and the panel's own
    const OWN_MARKS = { dark: { icon: 'mdi-weather-night' }, unknown: { icon: 'mdi-help-circle-outline' } };
    $: marks = { ...OWN_MARKS, ...Object.fromEntries(departureFeatures.flatMap((feature) => Object.entries(feature.departure.indicators).map(([id, mark]) => [`${feature.id}.${id}`, mark]))) };
    // a departure looked at in the strip is not the ride's until it is taken: tapping one shows its figures, the button leaves then
    let previewAt: number = null;
    // given up when the page took it, or had it given back for a fetch: nothing to revert then. Only once the page has said it is looking:
    // it says so a flush after the tap
    let sawLook = false;
    $: if (committed !== undefined) {
        sawLook = true;
    } else if (sawLook) {
        sawLook = false;
        previewAt = null;
    }
    $: if (previewAt !== null && previewAt === chosenAt) {
        previewAt = null;
    }
    $: selectedAt = previewAt ?? chosenAt;
    $: selected = cells.find((cell) => cell.at === selectedAt) ?? chosen;
    $: listCells = cells.map((cell) => ({ ...cell, selected: cell.at === selectedAt, marks: cell.indicators.flatMap((id) => (marks[id] ? [marks[id]] : [])) }));
    // tapping a departure shows the page as it would be: everything read for it, kept only by `leaveAt`
    function look(cell: StripCell) {
        if (cell.past) {
            return;
        }
        if (cell.chosen) {
            cancelLook();
            return;
        }
        previewAt = cell.at;
        dispatch('change', { analysis: withDeparture(analysis, item.geometry, { mode: 'planned', at: cell.at, ...(kept ? { keepPast: true } : {}) }), preview: true });
    }
    function cancelLook() {
        if (previewAt !== null) {
            previewAt = null;
            dispatch('revert');
        }
    }
    // what a feature asks of the route is asked of the route as it is, not as it is being looked at
    function runAction(action: () => void) {
        cancelLook();
        action();
    }
    function leaveAt(at: number) {
        previewAt = null;
        takenHere = true;
        setDeparture(at);
    }
    // a departure looked at and not taken is given back with the panel
    onDestroy(cancelLook);
    // the pace and the stops take room the strip is read with: folded away until asked for
    let paceOpen = false;
    $: chosen = cells.find((cell) => cell.chosen);
    // the sunset of the day the ride leaves
    $: sunset = selected ? nextSunset(selected.at) : NaN;
    // the sunset the ride rides towards: a late departure is past today's
    function nextSunset(at: number) {
        const today = getTimes(new Date(at), lat, lon).sunset.getTime();
        return today >= at ? today : getTimes(new Date(at + 24 * 3600 * 1000), lat, lon).sunset.getTime();
    }

    // where the strip is looked at from: asked for when the panel opens (the first run of `departureKey` below) and when the departure is not
    // the strip's own doing (picked in the dialog, `now`). Not as the clock goes, nor as a departure is looked at in the strip: it is in view already
    let strip: NativeViewElementNode<ScrollView>;
    $: departureKey = String(fixedStart(inputs.departure) ?? 'now');
    let showPending = false;
    let takenHere = false;
    // the cells are in the strip once the page has changed the analysis and the list holds them
    function requestShow() {
        showPending = true;
        tick().then(showChosen);
    }
    // runs when its value changes only, and at start
    $: (departureKey, onDepartureChange());
    function onDepartureChange() {
        if (takenHere) {
            takenHere = false;
        } else {
            requestShow();
        }
    }
    // also asked by the strip, which is not always there yet when the departure is: once it is loaded and laid out
    function showChosen() {
        const view = strip?.nativeView;
        const width = view?.getActualSize().width;
        // not before its cells are laid out
        if (!showPending || !view?.isLoaded || !width || !view.scrollableWidth) {
            return;
        }
        showPending = false;
        const { center, index } = stripScroll(cells, isSnapshot(inputs.departure) ? 'planned' : inputs.departure.mode);
        // the middle of the strip does not go past either end by itself
        const start = index * STRIP_CELL - (center ? (width - STRIP_CELL) / 2 : 0);
        view.scrollToHorizontalOffset(Math.max(0, Math.min(start, cells.length * STRIP_CELL - width)), false);
    }
    $: zone = routeTimeZone(inputs.departure);

    function clock(at: number) {
        return formatTime(at, 'LT', zone.offset);
    }

    // what the features say of themselves: a line under the strip, a button beside the departure
    $: statuses = $routeAnalysisChanges >= 0 ? departureFeatures.flatMap((feature) => feature.departure.status?.({ item }) ?? []) : [];
    $: action = statuses.find((status) => status.action)?.action;
    // one line under the strip: what it is scored on, and what the features say of their data
    $: noteText = statuses.some((status) => status.scoring)
        ? [...statuses.map((status) => status.note), uncovered ? lc('when_unknown_note') : ''].filter(Boolean).join(' · ')
        : [lc('when_darkness_only'), ...statuses.map((status) => status.note)].join(' ');
    // the moon over the dark part of the ride: its phase, and how long it is up to light the way
    $: moon = selected && selected.darkMinutes > 0 ? nightMoon(selected.at, selected.arrival, lat, lon) : null;
    $: updatedAt = statuses.find((status) => status.updatedAt)?.updatedAt;
    function isSelected(entry: (typeof ACTIVITIES)[number], activity: Activity | undefined) {
        return activity?.kind === entry.activity.kind && (entry.activity.kind === 'hike' || activity?.subtype === entry.activity.subtype);
    }

    function setActivity(entry: (typeof ACTIVITIES)[number]) {
        previewAt = null;
        dispatch('change', { analysis: withActivity(analysis, item.geometry, { ...entry.activity, origin: 'user' }), full: true });
    }
    function setDeparture(at: number | null) {
        previewAt = null;
        // now is a snapshot: it keeps the time it was taken at, and what is read at a time is read again for it
        // a plan kept at its own time stays so as another is taken in the same day
        dispatch('change', { analysis: withDeparture(analysis, item.geometry, at === null ? stampNow({ mode: 'now' }, Date.now()) : { mode: 'planned', at, ...(kept ? { keepPast: true } : {}) }) });
        // the route has the departure now: what a feature needs for it, it asks for
        tellDeparture(departureFeatures, { item }, at === null ? 'restamped' : 'taken');
    }
    async function pickDeparture() {
        try {
            const picked = await pickDateTime({ date: new Date(chosenAt), title: lc('depart_at'), is24Hour: true });
            if (picked) {
                setDeparture(picked.getTime());
            }
        } catch (error) {
            showError(error);
        }
    }

    // a slider moves in steps while dragged: the analysis is saved once it settles
    let paceTimer: ReturnType<typeof setTimeout>;
    // what the sliders show while dragged, before it is saved
    let multiplier: number;
    let stops: number;
    $: multiplier = inputs.pace.multiplier;
    $: stops = inputs.pace.stopsMinPerHour;
    let pendingPace: { multiplier?: number; stopsMinPerHour?: number } = null;
    function savePace() {
        clearTimeout(paceTimer);
        if (pendingPace) {
            const pace = pendingPace;
            pendingPace = null;
            previewAt = null;
            dispatch('change', { analysis: withPace(analysis, item.geometry, pace) });
            // the weather reads the same hours at another pace: only what reads the ride's times again has to hear it
            tellDeparture(departureFeatures, { item }, 'paced');
        }
    }
    function setPace(pace: { multiplier?: number; stopsMinPerHour?: number }) {
        multiplier = pace.multiplier ?? multiplier;
        stops = pace.stopsMinPerHour ?? stops;
        pendingPace = { ...pendingPace, ...pace };
        clearTimeout(paceTimer);
        paceTimer = setTimeout(savePace, SLIDER_SAVE_DELAY);
    }
    // a change still waiting when the panel closes is saved, not lost
    onDestroy(savePace);

    // the best departure is told by its star and a faint wash of the accent: the colours are the ride's, not the choice's
    function fillOf(cell: StripCell & { selected: boolean }) {
        return cell.selected ? colorSurfaceFill : cell.best && !isEInk ? colorPrimaryContainer : null;
    }
    const levelPercent = (level: StripCell['level']) => Math.round(LEVEL_SHARE[level] * 100);
    const multiplierText = (value: number) => '×' + value.toFixed(2);
</script>

<stacklayout class="route-when" {...$$restProps}>
    {#if imported}
        <wraplayout class="route-when-chips">
            {#each ACTIVITIES as entry}
                <UiChip icon={entry.icon} label={entry.label} selected={isSelected(entry, activity)} onTap={() => setActivity(entry)} />
            {/each}
        </wraplayout>
    {/if}
    {#if done}
        <wraplayout class="route-when-chips">
            <UiChip
                icon="ph-clock-counter-clockwise"
                label={recording ? lc('when_recorded') : `${lc('when_ridden')} · ${formatTime(chosenAt, 'ddd D MMM', zone.offset)} ${clock(chosenAt)}`}
                selected={true}
                onTap={() => !recording && pickRidden()}
            />
            <UiChip label={lc('when_plan_route')} onTap={planRoute} />
        </wraplayout>
    {:else}
        <gridlayout columns="auto,auto,*,auto">
            <UiChip
                icon="ph-calendar-dots"
                label={inputs.departure.mode === 'planned'
                    ? `${formatTime(chosenAt, 'ddd D MMM', zone.offset)} ${clock(chosenAt)}`
                    : isSnapshot(inputs.departure)
                      ? lc('when_now_at', clock(chosenAt))
                      : lc('now')}
                selected={inputs.departure.mode === 'planned' || isSnapshot(inputs.departure)}
                onTap={pickDeparture}
            />
            {#if inputs.departure.mode === 'planned' || isSnapshot(inputs.departure)}
                <UiChip col={1} icon="ph-clock" label={lc('now')} onTap={() => setDeparture(null)} />
            {/if}
            <!-- what a feature asks to be done: fetch its data again... -->
            {#if action}
                <RoundButton accessibilityLabel={action.label} col={3} icon={action.icon} iconFontFamily={$fonts.mdi} size="compact" tonal onTap={() => runAction(action.run)} />
            {/if}
        </gridlayout>
        <UiChip horizontalAlignment="left" icon="ph-clock-counter-clockwise" label={lc('when_ridden_pick')} onTap={pickRidden} />
        <!-- a few dozen cells at most: a scroll view, not a list nested in the page's list, whose native cells the page's list gives up with its own rows -->
        <scrollview bind:this={strip} height={88} marginTop={6} orientation="horizontal" on:layoutChanged={showChosen} on:loaded={showChosen}>
            <stacklayout orientation="horizontal" on:layoutChanged={showChosen}>
                {#each listCells as cell (cell.at)}
                    <gridlayout
                        class="route-when-cell"
                        width={STRIP_CELL - 4}
                        backgroundColor={fillOf(cell)}
                        borderColor={cell.selected ? colorOnSurface : cell.chosen ? colorOnSurfaceVariant : 'transparent'}
                        borderWidth={cell.selected ? 1.5 : 1}
                        opacity={cell.past ? 0.35 : cell.uncovered ? 0.7 : 1}
                        rows="auto,auto,*,3"
                        on:tap={() => look(cell)}
                    >
                        <label class={classes('route-when-cell-time', (cell.selected || cell.chosen) && 'strong')} text={clock(cell.at)} />
                        <!-- what the ride is worth a mark for: the best one's star, then the features' marks, the dark, a feature knowing nothing of it -->
                        <!-- always the same three spans: a label's children that come and go break the recycled cell -->
                        <label fontSize={15} horizontalAlignment="center" marginTop={4} row={1} visibility={cell.best || cell.marks.length ? 'visible' : 'collapse'}>
                            <span color={colorPrimary} fontFamily={$fonts.mdi} fontSize={15} text={cell.best ? 'mdi-star' : ''} />
                            <span color={greys ? colorOnSurface : (cell.marks[0]?.color ?? colorOnSurfaceVariant)} fontFamily={$fonts.mdi} fontSize={15} text={cell.marks[0]?.icon ?? ''} />
                            <span color={greys ? colorOnSurface : (cell.marks[1]?.color ?? colorOnSurfaceVariant)} fontFamily={$fonts.mdi} fontSize={15} text={cell.marks[1]?.icon ?? ''} />
                        </label>
                        <!-- what a feature says of the ride in a figure, as a chip with its bar when it has a share: as oss-weather shows the rain of an hour -->
                        <Chip
                            bar={cell.figure?.share > 0 ? cell.figure.share : null}
                            color={cell.figure?.color}
                            height={22}
                            horizontalAlignment="center"
                            marginRight={0}
                            marginTop={0}
                            padding="0 8"
                            row={2}
                            value={cell.figure?.text}
                            verticalAlignment="middle"
                            visibility={cell.figure?.share > 0 ? 'visible' : 'collapse'}
                        />
                        <label class="route-when-cell-figure" row={2} text={cell.figure?.text ?? ''} visibility={cell.figure && !(cell.figure.share > 0) ? 'visible' : 'collapse'} />
                        <!-- the score, longer the better: the star says which is best, the colours stay the weather's -->
                        <gridlayout
                            backgroundColor={colorOutlineVariant}
                            backgroundImage={`linear-gradient(to right, ${colorOnSurfaceVariant} ${levelPercent(cell.level)}%, transparent ${levelPercent(cell.level)}%)`}
                            borderRadius={1.5}
                            margin="0 12"
                            row={3}
                        />
                    </gridlayout>
                {/each}
            </stacklayout>
        </scrollview>
        <label class="route-when-note" text={noteText} textWrap={true} />
        <!-- the pace and the stops, folded: what they are is on the header -->
        <gridlayout class="route-when-fold" columns="*,auto" on:tap={() => (paceOpen = !paceOpen)}>
            <label class="route-when-fold-text" text={`${lc('when_pace_stops')} · ${multiplierText(multiplier)} · ${lc('when_stops_value', stops)}`} />
            <label class="route-caret" col={1} fontFamily={$fonts.ph} text={paceOpen ? 'ph-caret-up' : 'ph-caret-down'} />
        </gridlayout>
        {#if paceOpen}
            <SettingRow
                compact
                class="route-when-slider"
                captionLeft={multiplierText(PACE_MIN)}
                captionRight={multiplierText(PACE_MAX)}
                defaultPosition={(DEFAULT_PACE.multiplier - PACE_MIN) / (PACE_MAX - PACE_MIN)}
                slider={{ min: PACE_MIN * 100, max: PACE_MAX * 100, step: 5, value: Math.round(inputs.pace.multiplier * 100) }}
                title={lc('when_pace')}
                valueText={multiplierText(multiplier)}
                onSlide={(value) => setPace({ multiplier: Math.round(value) / 100 })}
            />
            <SettingRow
                compact
                class="route-when-slider"
                captionLeft="0"
                captionRight={lc('when_stops_value', STOPS_MAX)}
                defaultPosition={DEFAULT_PACE.stopsMinPerHour / STOPS_MAX}
                slider={{ min: 0, max: STOPS_MAX, step: 1, value: inputs.pace.stopsMinPerHour }}
                title={lc('when_stops')}
                valueText={lc('when_stops_value', stops)}
                onSlide={(value) => setPace({ stopsMinPerHour: Math.round(value) })}
            />
        {/if}
        {#if selected}
            <!-- the ride of the departure looked at, as oss-weather tops its page: the figure, then what goes with it -->
            <gridlayout class="route-when-ride" columns="*,auto" rows="auto,auto">
                <label class="route-when-ride-times" text={`${clock(selected.at)} → ${clock(selected.arrival)}`} />
                {#if updatedAt}
                    <label class="route-when-ride-updated" col={1} text={lc('when_updated', clock(updatedAt))} />
                {/if}
                <!-- always the same spans, empty when there is nothing to say: the gaps are spaces -->
                <label class="route-when-ride-facts" colSpan={2} row={1} visibility={!isNaN(sunset) || selected.darkMinutes > 0 || moon ? 'visible' : 'collapse'}>
                    <span color={greys ? colorOnSurface : SUNSET_COLOR} fontFamily={$fonts.mdi} fontSize={17} text={isNaN(sunset) ? '' : 'mdi-weather-sunset-down'} />
                    <span text={isNaN(sunset) ? '' : ' ' + clock(sunset) + '    '} />
                    <span color={greys ? colorOnSurface : DARK_COLOR} fontFamily={$fonts.mdi} fontSize={17} text={selected.darkMinutes > 0 ? 'mdi-weather-night' : ''} />
                    <span text={selected.darkMinutes > 0 ? ' ' + lc('when_dark', Math.round(selected.darkMinutes)) : ''} />
                    <span text={moon ? '    ' : ''} />
                    <span color={greys ? colorOnSurface : MOON_COLOR} fontFamily={$fonts.mdiData} fontSize={17} text={moon ? moon.glyph : ''} />
                    <span text={moon ? ' ' + moon.illumination + ' %' + (moon.moonlitMinutes > 0 ? ' · ' + lc('when_moon_up', moon.moonlitMinutes) : '') : ''} />
                </label>
            </gridlayout>
        {/if}
        {#if previewAt !== null}
            <stacklayout class="route-when-actions" orientation="horizontal">
                <Button icon="ph-check-square" kind="filled" label={lc('when_leave_at', clock(previewAt))} marginRight={8} onTap={() => leaveAt(previewAt)} />
                <Button kind="tonal" label={lc('cancel')} onTap={cancelLook} />
            </stacklayout>
        {/if}
    {/if}
</stacklayout>
