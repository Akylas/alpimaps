<script lang="ts">
    // a route's own page: its map pinned under the bar, then, scrolling, its tiles, its profile read through the lens and one card per feature section.
    // The rows are plain views in one scrollview: a section is its header and, while open, its body rows.
    import { FormattedString, type GridLayout, type ScrollEventData, type ScrollView, type StackLayout, Span, type View } from '@nativescript/core';
    import { VerticalPosition } from '@nativescript-community/ui-popover';
    import { showError } from '@shared/utils/showError';
    import { goBack, navigate } from '@shared/utils/svelte/ui';
    import RouteStatTiles from '~/components/bottomsheet/RouteStatTiles.svelte';
    import TripStrip from '~/routeFeatures/page/TripStrip.svelte';
    import { dayFormat, daysFrom, tripTimes } from '~/routeFeatures/page/trip';
    import WhenPanel from '~/routeFeatures/page/WhenPanel.svelte';
    import { departureStale, fixedStart, offsetAtFor, resolveStart } from '~/utils/routeAnalysis/departure';
    import { withDeparture } from '~/utils/routeAnalysis/storage';
    import type { RouteAnalysis } from '~/utils/routeAnalysis/types';
    import { onDestroy, onMount, tick } from 'svelte';
    import { get } from 'svelte/store';
    import { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { formatTime, lc } from '~/helpers/locale';
    import { formatter } from '~/mapModules/ItemFormatter';
    import { getMapContext } from '~/mapModules/MapModule';
    import type { Item } from '~/models/Item';
    import Chip from '~/components/common/Chip.svelte';
    import Button from '~/components/ui/Button.svelte';
    import PinnedMap from '~/components/ui/PinnedMap.svelte';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import { classes } from '~/components/ui/classes';
    import { animateHeight, naturalHeight } from '~/components/ui/motion';
    import RouteLensCard from '~/routeFeatures/lens/RouteLensCard.svelte';
    import RouteHeroMap from '~/routeFeatures/page/RouteHeroMap.svelte';
    import { analysisChanged, keepLook, leaveNow, lookAt, revertLook, routeAnalysisChanges, saveAnalysis } from '~/routeFeatures/analysisRunner';
    import { focusKeyOf } from '~/routeFeatures/lens/routeFocusStore';
    import { focusLensSection } from '~/routeFeatures/lens/routeLensStore';
    import { type PageRow, type StoredSections, isSectionOpen, keepRows, pageRows } from '~/routeFeatures/page/rows';
    import { type LensId, type LensSection, type RoutePageSection, endVisit, lazyComponents, routeFeatureChanges, routeFeatures, routePageSections, tellDeparture } from '~/routeFeatures/registry';
    import { ROUTE_LENS_CARD_HEIGHT } from '~/utils/navigation';
    import { shareItem } from '~/mapModules/itemActions';
    import type { AppBar } from '@nativescript-community/ui-appbar';
    import type { MenuItem } from '@nativescript-community/ui-menu';
    import { utcOffsetAt } from '~/utils/timezone';
    import { colors, fonts, screenWidthDips, windowInset } from '~/variables';

    export let item: Item;
    /** opened from the Time tile: the When panel shows */
    export let openWhen = false;

    $: ({ colorCanvas, colorOnSurfaceVariant } = $colors);

    const MAP_HEIGHT = 176;
    /** what the page leaves at its foot for the departure button: its height and the margin under it */
    const FAB_ROOM = 40 + 16;
    // the map is the page's, not the content's: it stays where it is while the content scrolls
    let mapExpanded = false;
    let scrollView: NativeViewElementNode<ScrollView>;
    let content: NativeViewElementNode<StackLayout>;
    let tripCard: NativeViewElementNode<GridLayout>;
    let whenCard: NativeViewElementNode<GridLayout>;
    let sectionCards: Record<string, NativeViewElementNode<GridLayout>> = {};
    let scrolled = 0;
    // the times of the ride are the bar's subtitle once the strip that says them has scrolled away
    let tripBottom = Infinity;
    $: tripHidden = scrolled > tripBottom;

    function topOf(card: NativeViewElementNode<View>) {
        const view = card?.nativeView;
        const parent = content?.nativeView;
        return view && parent ? view.getLocationRelativeTo(parent).y : null;
    }
    function measureTrip() {
        const top = topOf(tripCard);
        tripBottom = top === null ? Infinity : top + tripCard.nativeView.getActualSize().height;
    }
    function onScroll(event: ScrollEventData) {
        scrolled = event.scrollY;
    }
    function scrollTo(card: NativeViewElementNode<View>) {
        const top = topOf(card);
        if (top !== null) {
            scrollView.nativeView.scrollToVerticalOffset(Math.max(0, top - 8), true);
        }
    }
    function isInView(card: NativeViewElementNode<View>) {
        const top = topOf(card);
        return top !== null && top < scrolled + scrollView.nativeView.getActualSize().height && top + card.nativeView.getActualSize().height > scrolled;
    }

    const mapContext = getMapContext();
    let heroMap: RouteHeroMap;
    const sectionComponents = lazyComponents();

    $: title = formatter.getItemTitle(item);
    // the name, not the title: an unnamed route's title is its address, which the subtitle would repeat
    $: subtitle = formatter.getItemSubtitle(item, formatter.getItemName(item));

    $: sections = routePageSections($routeFeatures);
    // what the user opened, for this visit only: the page always opens on its tiles and profile
    let stored: StoredSections = {};
    // the card is the profile feature's, which the user can switch off
    const hasProfileCard = get(routeFeatures).some((feature) => feature.id === 'profile') && !!item?.profile?.data?.length;

    let rows: PageRow[] = [];
    // a feature's rows changed (the steep list folded, a setting) or the user opened a section: the rows are made again, a row that did not change keeping its object
    $: refreshRows($routeFeatureChanges, item, stored, sections);
    function refreshRows(..._changed: unknown[]) {
        rows = keepRows(rows, pageRows({ sections, ctx: { item }, stored, hasProfile: hasProfileCard }));
    }
    // a section's body is its own component, loaded the first time it opens: the rows come once it is there
    // the body rows grow from nothing as it opens and shrink to nothing before it goes: no gap is left, the rows under follow
    let bodyViews: Record<string, NativeViewElementNode<GridLayout>> = {};
    const moving = new Set<string>();
    function bodyViewsOf(section: RoutePageSection) {
        return rows.flatMap((row) => (row.type === 'body' && row.section === section.id && bodyViews[row.key]?.nativeView ? [bodyViews[row.key].nativeView] : []));
    }
    async function setSectionOpen(section: RoutePageSection, open: boolean) {
        // a tap while it moves is not another move
        if (moving.has(section.id)) {
            return;
        }
        moving.add(section.id);
        try {
            if (open) {
                await sectionComponents.load(section.id, section.component);
            }
            if (isSectionOpen(section, stored) === open) {
                return;
            }
            if (open) {
                stored = { ...stored, [section.id]: true };
                await tick();
                // measured and hidden before the rows are drawn
                const views = bodyViewsOf(section).map((view) => ({ view, height: naturalHeight(view) }));
                await Promise.all(views.map(({ height, view }) => animateHeight(view, { height, opening: true })));
            } else {
                const views = bodyViewsOf(section).map((view) => ({ view, height: view.getActualSize().height }));
                await Promise.all(views.map(({ height, view }) => animateHeight(view, { height, opening: false })));
                stored = { ...stored, [section.id]: false };
            }
        } finally {
            moving.delete(section.id);
        }
    }
    function toggleSection(section: RoutePageSection) {
        return setSectionOpen(section, !isSectionOpen(section, stored));
    }
    // the panel comes after the strip, else after the tiles
    $: whenAfter = rows.some((row) => row.type === 'trip') ? 'trip' : 'tiles';

    // the departure: the button says it, the panel under the tiles sets it
    let whenOpen = openWhen;
    // the button opens the panel and brings it into view; with the panel in view already it closes it
    function onWhenTap() {
        if (whenOpen && isInView(whenCard)) {
            return toggleWhen();
        }
        if (whenOpen) {
            scrollTo(tripCard);
            return;
        }
        return toggleWhen();
    }
    // the panel is under the strip: it grows from nothing and comes to the top of the page (the map stays pinned over it), and shrinks to nothing before it goes
    let whenMoving = false;
    async function toggleWhen() {
        if (whenMoving) {
            return;
        }
        whenMoving = true;
        try {
            if (whenOpen) {
                const view = whenCard?.nativeView;
                if (view) {
                    await animateHeight(view, { height: view.getActualSize().height, opening: false });
                }
                whenOpen = false;
                return;
            }
            whenOpen = true;
            await tick();
            const view = whenCard?.nativeView;
            if (view) {
                await animateHeight(view, { height: naturalHeight(view), opening: true });
            }
            scrollTo(tripCard);
        } finally {
            whenMoving = false;
        }
    }
    let now = Date.now();
    const clockTimer = setInterval(() => (now = Date.now()), 60000);
    onDestroy(() => clearInterval(clockTimer));
    // a departure looked at and not taken is not the route's
    onDestroy(giveBackLook);
    // what the sections had open, as the climbs' steep list, is not kept for the next route
    onDestroy(endVisit);
    // `>= 0` is always true: it reruns this when the analysis changed in place
    $: analysis = $routeAnalysisChanges >= 0 ? item?.analysis : null;
    $: departure = analysis?.inputs.departure ?? { mode: 'now' as const };
    $: trip = analysis ? tripTimes(item, now, utcOffsetAt) : null;
    $: arrivalAt = trip ? trip.end : item?.route?.totalTime ? resolveStart(departure, now) + item.route.totalTime * 1000 : NaN;
    // a plan that has gone by, or a now whose data is old: the banner offers to move it to the clock. "keep" keeps a plan at its own time, the
    // route read then; a now is only put away for this visit
    $: passed = departureStale(departure, now);
    let keptAt: number | undefined;
    function keepDeparture() {
        if (departure.mode === 'planned') {
            onAnalysisChange({ analysis: withDeparture(item.analysis, item.geometry, { ...departure, keepPast: true }) });
            // the route is read at another time now: what a feature needs for it, it asks for
            tellDeparture($routeFeatures, { item }, 'taken');
            return;
        }
        keptAt = departure.at;
    }
    $: departureGone = passed && departure.at !== keptAt;
    $: offsetAt = offsetAtFor(departure, utcOffsetAt);
    function clock(at: number) {
        return formatTime(at, 'LT', offsetAt(at));
    }
    // a departure that is not today says its day: the weekday ahead, the date for a day gone
    function dayAndClock(at: number) {
        const day = dayFormat(daysFrom(at, now, offsetAt));
        return `${day ? formatTime(at, day, offsetAt(at)) + ' ' : ''}${clock(at)}`;
    }
    // a ride that was done is not planned: the button says it was recorded, the bar when it was ridden
    $: recorded = departure.mode === 'recorded';
    $: rideLabel = recorded && trip ? `${lc('when_ridden')} · ${clock(trip.start)} – ${clock(trip.end)}` : '';
    // with no recording, the day it was ridden
    $: departLabel = recorded
        ? analysis?.recorded || !trip
            ? lc('when_recorded')
            : `${lc('when_ridden')} · ${dayAndClock(trip.start)}`
        : fixedStart(departure) !== undefined
          ? dayAndClock(fixedStart(departure))
          : lc('now');
    // the bar's line under the title: when it leaves and arrives
    $: whenLabel = recorded ? departLabel : `${departLabel}${isNaN(arrivalAt) ? '' : ' → ' + clock(arrivalAt)}`;

    // the times change in place: what shows them follows the analysis' changes. The activity changes what the whole page reads.
    // A departure looked at in the When panel: the page shows the route as it would be, and the runner keeps what the item had to give
    // back. Nothing of it is saved until the departure is taken
    function onAnalysisChange({ analysis, full, preview }: { analysis: RouteAnalysis; full?: boolean; preview?: boolean }) {
        if (preview) {
            lookAt(item, analysis);
        } else {
            keepLook(item);
            item.analysis = analysis;
            saveAnalysis(item, analysis);
        }
        analysisChanged();
        if (full) {
            item = item;
        }
    }
    function giveBackLook() {
        revertLook(item);
    }
    // an unsaved route keeps its analysis on the item until it is saved with it
    function isSaved(route: Item) {
        return route?.id !== undefined && route.id !== null;
    }
    // a ride that was done did not leave now: its times are the recording's
    const departNow = () => !recorded && leaveNow(item);

    // the insight line's `›` on this page: the lens' own section, opened and brought into view
    function sectionOf(lens: LensId) {
        const section = sections.find((candidate) => candidate.lens === lens);
        if (!section || !rows.some((row) => row.key === 'section:' + section.id)) {
            return undefined;
        }
        return async () => {
            await setSectionOpen(section, true);
            await tick();
            scrollTo(sectionCards[section.id]);
        };
    }

    // a row of a section asks to focus a stretch of the route: it is read in the section's lens
    function focusOn(section: RoutePageSection, lensSection: LensSection) {
        if (!lensSection || !section.lens) {
            return;
        }
        focusLensSection(focusKeyOf(item), section.lens, lensSection);
    }

    function bodyProps(row: PageRow) {
        return row.type === 'body' && row.row.data !== undefined ? { data: row.row.data } : {};
    }

    // a font icon for the bar and its menu, drawn from a span
    function mdiIcon(glyph: string) {
        const span = new Span();
        span.text = glyph;
        span.fontFamily = $fonts.mdi;
        span.fontSize = 24;
        const icon = new FormattedString();
        icon.spans.push(span);
        return icon;
    }
    // svelte-native does not type the nested android.* properties
    const navigationIcon = { 'android.systemIcon': 'ic_menu_back' };
    let appBar: NativeViewElementNode<AppBar>;
    // Android: the bar lifts with the content. Not on iOS, where a scroll target is pinned to the whole page, over the map pinned above it
    onMount(() => {
        if (__ANDROID__) {
            appBar.nativeView.scrollTarget = scrollView.nativeView;
        }
    });
    let menu: MenuItem[];
    $: menu = [
        { title: lc('show_on_map'), icon: mdiIcon('mdi-map-outline'), onSelect: showOnMap },
        { title: lc('share'), icon: mdiIcon('mdi-share-variant'), onSelect: () => shareItem(item, appBar?.nativeView, VerticalPosition.BELOW) },
        ...(isSaved(item) ? [{ title: lc('edit'), icon: mdiIcon('mdi-pencil'), onSelect: editItem }] : [])
    ];

    // the item's own form: its name, colour and style
    async function editItem() {
        try {
            const ItemEdit = (await import('~/components/items/ItemEdit.svelte')).default;
            navigate({ page: ItemEdit, props: { item } });
        } catch (error) {
            showError(error);
        }
    }

    // the main map, wherever the page was opened from: the items list may be between them
    function showOnMap() {
        goBack({ to: mapContext.getMainPage() });
        mapContext.selectItem({ item, isFeatureInteresting: true });
    }
</script>

<appPage backgroundColor={colorCanvas}>
    <appBar bind:this={appBar} scrollBehavior="lift">
        <navigationButton {...navigationIcon} on:tap={() => goBack()} />
        <!-- the title on two lines, which the bar's own title does not do -->
        <stacklayout horizontalAlignment={__ANDROID__ ? 'left' : 'center'} verticalAlignment="middle" width={__IOS__ ? screenWidthDips - 140 : null}>
            <label class="ui-bar-title" lineBreak="end" maxLines={1} text={title || ''} />
            <label
                class="ui-bar-subtitle"
                lineBreak="end"
                maxLines={1}
                text={((tripHidden || whenOpen) && !isNaN(arrivalAt) ? rideLabel || whenLabel : subtitle) || ''}
                visibility={((tripHidden || whenOpen) && !isNaN(arrivalAt)) || subtitle ? 'visible' : 'collapse'}
            />
        </stacklayout>
        <appBarItem android.position="actionBar" icon={mdiIcon('mdi-dots-vertical')} ios.position="right" {menu} text={lc('more')} />
    </appBar>
    <PinnedMap bind:expanded={mapExpanded} height={MAP_HEIGHT} onMainMap={showOnMap}>
        <RouteHeroMap slot="map" bind:this={heroMap} {item} />
        <!-- the whole route again, after a section or a point was looked at -->
        <svelte:fragment slot="buttons">
            <RoundButton class="ui-pinned-button" accessibilityLabel={lc('route_show_whole')} floating icon="ph-frame-corners" size="bar" onTap={() => heroMap?.showWholeRoute()} />
        </svelte:fragment>
        <scrollview bind:this={scrollView} on:scroll={onScroll}>
            <stacklayout bind:this={content} paddingBottom={16 + FAB_ROOM + (__ANDROID__ ? $windowInset.bottom : 0)}>
                {#if departureGone}
                    <gridlayout class="route-row">
                        <gridlayout class="route-passed" columns="*,auto,auto">
                            <label
                                class="route-passed-text"
                                text={departure.mode === 'planned' ? lc('when_departure_passed', dayAndClock(departure.at)) : lc('when_snapshot_old', dayAndClock(departure.at))}
                                textWrap={true}
                            />
                            <Button col={1} kind="text" label={lc('when_use_now')} onTap={departNow} />
                            <Button col={2} kind="text" label={lc('when_keep')} onTap={keepDeparture} />
                        </gridlayout>
                    </gridlayout>
                {/if}
                {#each rows as row (row.key)}
                    {#if row.type === 'tiles'}
                        <!-- the tiles keep their own 44 high: the row around them does not follow what they show -->
                        <gridlayout backgroundColor={colorCanvas} height={52} paddingTop={8}>
                            <RouteStatTiles docked={true} {item} padding="0 8" sheetWidth={screenWidthDips} on:when={toggleWhen} />
                        </gridlayout>
                    {:else if row.type === 'trip'}
                        <gridlayout class="route-row">
                            <gridlayout bind:this={tripCard} class="route-card" on:layoutChanged={measureTrip}>
                                <TripStrip {item} open={whenOpen} on:when={toggleWhen} />
                            </gridlayout>
                        </gridlayout>
                    {:else if row.type === 'profile'}
                        <gridlayout class="route-row">
                            <gridlayout class="route-card" height={ROUTE_LENS_CARD_HEIGHT}>
                                <RouteLensCard besideMap={false} {item} moreFor={sectionOf} />
                            </gridlayout>
                        </gridlayout>
                    {:else if row.type === 'section'}
                        <gridlayout class="route-row">
                            <gridlayout
                                bind:this={sectionCards[row.section.id]}
                                class={classes('route-card', 'route-section', row.open && 'open')}
                                columns="36,*,auto"
                                on:tap={() => toggleSection(row.section)}
                            >
                                <label class="route-section-icon" fontFamily={$fonts.mdi} text={row.icon ?? row.section.icon} />
                                <stacklayout class="route-section-text" col={1}>
                                    <label class="route-section-title" text={row.section.title({ item })} />
                                    <!-- the summary as chips: an icon and its figure, in their colours, open or not: the rows under it do not say it again.
                                         They wrap onto a line of their own when there are more than fit: none is cut off -->
                                    {#if row.facts?.length}
                                        <wraplayout>
                                            {#each row.facts as fact}
                                                <Chip
                                                    alert={fact.alert ?? false}
                                                    bar={fact.bar ?? null}
                                                    color={fact.color}
                                                    height={24}
                                                    icon={fact.icon}
                                                    iconColor={fact.iconColor}
                                                    label={fact.label}
                                                    marginTop={2}
                                                    note={fact.note}
                                                    text={fact.text}
                                                    tint={fact.tint}
                                                    unit={fact.unit}
                                                    value={fact.value}
                                                />
                                            {/each}
                                        </wraplayout>
                                    {:else if row.summary}
                                        <label class="route-section-summary" lineBreak="end" maxLines={1} text={row.summary} />
                                    {/if}
                                </stacklayout>
                                <label class="route-caret" col={2} fontFamily={$fonts.ph} text={row.open ? 'ph-caret-up' : 'ph-caret-down'} />
                            </gridlayout>
                        </gridlayout>
                    {:else if row.type === 'body'}
                        <gridlayout bind:this={bodyViews[row.key]} class="route-row joined">
                            <gridlayout class={classes('route-card', 'body', row.last && 'last')} height={row.row.height ?? 'auto'} paddingBottom={row.last ? 8 : 0}>
                                {#if $sectionComponents[row.section]}
                                    <svelte:component
                                        this={$sectionComponents[row.section]}
                                        {item}
                                        {...bodyProps(row)}
                                        on:focus={(lensSection) =>
                                            focusOn(
                                                sections.find((section) => section.id === row.section),
                                                lensSection
                                            )}
                                    />
                                {/if}
                            </gridlayout>
                        </gridlayout>
                    {:else if row.type === 'footer'}
                        <label backgroundColor={colorCanvas} color={colorOnSurfaceVariant} fontSize={11} padding="16 16 0 16" text={lc('route_page_attribution')} textAlignment="center" />
                    {/if}
                    {#if row.key === whenAfter && whenOpen}
                        <gridlayout class="route-row">
                            <gridlayout bind:this={whenCard} class="route-card">
                                <WhenPanel {item} on:change={onAnalysisChange} on:revert={giveBackLook} />
                            </gridlayout>
                        </gridlayout>
                    {/if}
                {/each}
            </stacklayout>
        </scrollview>
    </PinnedMap>
    <appPageOverlay>
        <!-- the departure: an extended button over the content. Its words are when it leaves -->
        <Button
            class="route-fab"
            icon="ph-clock"
            kind={passed ? 'danger' : __IOS__ ? 'filled' : 'tonal'}
            horizontalAlignment="right"
            label={departLabel}
            marginBottom={16 + (__ANDROID__ ? $windowInset.bottom : 0)}
            onLongPress={departNow}
            onTap={onWhenTap}
            verticalAlignment="bottom"
            visibility={mapExpanded ? 'collapse' : 'visible'}
        />
    </appPageOverlay>
</appPage>
