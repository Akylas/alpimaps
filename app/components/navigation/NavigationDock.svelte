<script lang="ts">
    import { lc } from '@nativescript-community/l';
    import { Template } from '@nativescript-community/svelte-native/components';
    import { DismissReasons } from '@nativescript-community/ui-snackbar';
    import type { EventData } from '@nativescript/core';
    import { onDestroy } from 'svelte';
    import NavigationControls from '~/components/navigation/NavigationControls.svelte';
    import NavigationInfo from '~/components/navigation/NavigationInfo.svelte';
    import Surface from '~/components/ui/Surface.svelte';
    import { formatTime } from '~/helpers/locale';
    import { isEInk } from '~/helpers/theme';
    import { lazyComponents } from '~/routeFeatures/registry';
    import { SessionState, recordingState } from '~/handlers/GeoHandler';
    import { NavigationReroutedEvent, navigationService } from '~/services/NavigationService';
    import { NavigationState, navigationDockPages, navigationItem, navigationPage, navigationPageShown, navigationProgress, navigationScale, navigationState, navigationStats, navigationSummaryDone } from '~/stores/navigationStore';
    import { DOCK_DOTS_HEIGHT, DOCK_HEAD_HEIGHT, DOCK_PAGE_HEIGHT, DOCK_SUMMARY_HEIGHT, RECORDING_STRIP_HEIGHT, dockFigures, formatNavigationDuration, splitDistance, splitElevation, splitSpeed } from '~/utils/navigation';
    import { showSnack } from '~/utils/ui';
    import { colors } from '~/variables';

    $: ({ colorError, colorOnSurface, colorOnSurfaceVariant, colorOutline, colorPrimary } = $colors);

    async function onRerouted(event: EventData & { data?: { auto: boolean } }) {
        if (!event.data?.auto) {
            return;
        }
        const result = await showSnack({ message: lc('navigation_rerouted'), actionText: lc('navigation_undo_reroute'), hideDelay: 10000 });
        if (result?.reason === DismissReasons.ACTION) {
            navigationService.undoReroute();
        }
    }
    navigationService.on(NavigationReroutedEvent, onRerouted);
    onDestroy(() => navigationService.off(NavigationReroutedEvent, onRerouted));

    /** the dock of a ride recorded from the position: the summary row alone, of what was done, in place of a navigation's */
    export let recording = false;
    $: pages = recording ? [] : $navigationDockPages;
    // the pages' components load the first time they are in the dock
    const pageComponents = lazyComponents();
    $: pages.forEach((page) => pageComponents.load(page.id, page.component));
    // the page of the last ride when it is still there, else the first
    $: selectedIndex = Math.max(
        pages.findIndex((page) => page.id === $navigationPage),
        0
    );

    // the pages that cost something to read wait for the user to be on them
    // (not for a recording, whose bar must not take the page away from a navigation that replaces it)
    $: if (!recording) {
        navigationPageShown.set(pages[selectedIndex]?.id ?? null);
    }
    onDestroy(() => !recording && navigationPageShown.set(null));

    // the pager also says its page when the pages change under it: only the user's swipe is remembered
    function onPageChange(event: { value?: number }) {
        const page = pages[event['value']];
        if (page && event['value'] !== selectedIndex) {
            navigationPage.set(page.id);
        }
    }

    // a recording has no route to say what is left
    $: done = recording || $navigationSummaryDone;
    $: figures = dockFigures({
        progress: recording ? null : $navigationProgress,
        stats: $navigationStats,
        profile: recording ? undefined : $navigationItem?.profile,
        done,
        paused: recording ? $recordingState === SessionState.PAUSED : $navigationState === NavigationState.PAUSED,
        now: Date.now()
    });
    $: distanceParts = figures.distance === null ? null : splitDistance(figures.distance);
    $: ascentParts = figures.ascent === null ? null : splitElevation(figures.ascent);
    // the third figure: off the route says how far, paused (or done) says how long it moved, else the arrival
    $: third = figures.third;
    $: thirdLabel = (third?.kind === 'moving' ? lc('navigation_moving') : third?.kind === 'arrival' ? lc('navigation_arrival') : '').toUpperCase();
    $: thirdValue = !third ? '' : third.kind === 'off_route' ? lc('navigation_off_route_by', splitDistance(third.distance).join(' ')) : third.kind === 'moving' ? formatNavigationDuration(third.seconds) : formatTime(third.at);

    $: speedParts = $navigationStats ? splitSpeed($navigationStats.currentSpeed || 0) : null;
    $: recordingLabel = $recordingState === SessionState.PAUSED ? lc('navigation_paused') : lc('recording');

    $: scale = $navigationScale;
    $: pageHeight = Math.round(DOCK_PAGE_HEIGHT * scale);
    // the strip over the summary row, where a recording says it is one
    $: stripHeight = recording ? Math.round(RECORDING_STRIP_HEIGHT * scale) : 0;
</script>

<!-- the dock: docked to the screen edge (the sheet's steps include the home indicator), the main figures and the primary button, then one
     page of data to swipe through. A recording is not a navigation: the same figures on a card floating over the map -->
<Surface
    class={recording ? 'ui-floating-card nav-card' : 'nav-dock'}
    kind={recording ? 'floating' : 'sheet'}
    margin={recording ? '0 8 8 8' : 0}
    rows={[recording ? Math.round(DOCK_SUMMARY_HEIGHT * scale) + stripHeight : Math.round(DOCK_HEAD_HEIGHT * scale), pages.length ? pageHeight : 0, pages.length ? Math.round(DOCK_DOTS_HEIGHT * scale) : 0, '*'].join(',')}
    {...$$restProps}>
    <!-- the sheet drags from anywhere on the dock; the handle says it does -->
    {#if recording}
        <!-- not a navigation: no route, the map stays free. The dot is the colour of a recording light -->
        <label color={colorError} fontSize={10 * scale} fontWeight="bold" height={stripHeight} horizontalAlignment="left" marginLeft={14} marginTop={2} verticalAlignment="top">
            <cspan text="●  " />
            <cspan text={recordingLabel.toUpperCase()} />
        </label>
    {:else}
        <absolutelayout class="ui-grabber" marginTop={8} verticalAlignment="top" />
    {/if}
    <!-- a tap on the figures says what is done instead of what is left -->
    <gridlayout
        columns={recording ? '*,*,*,*,auto' : '*,*,1.5*,auto'}
        marginTop={recording ? stripHeight : Math.round(14 * scale)}
        padding="0 16"
        on:tap={() => !recording && navigationSummaryDone.update((value) => !value)}>
        <NavigationInfo
            label={done ? lc('navigation_done') : lc('remaining_distance')}
            labelFontSize={10}
            unit={distanceParts?.[1]}
            value={distanceParts ? distanceParts[0] + '' : '-'}
            valueFontSize={19} />
        <NavigationInfo
            col={1}
            label={done ? lc('navigation_climbed') : lc('remaining_ascent')}
            labelFontSize={10}
            unit={ascentParts?.[1]}
            value={ascentParts ? '+' + ascentParts[0] : '-'}
            valueFontSize={19} />
        <label col={2} lineBreak="end" maxLines={2} verticalAlignment="center">
            <cspan color={colorOnSurfaceVariant} fontSize={10 * scale} text={thirdLabel ? thirdLabel + '\n' : ''} />
            <cspan color={third?.kind === 'off_route' && !isEInk ? colorError : colorOnSurface} fontSize={(third?.kind === 'off_route' ? 15 : 19) * scale} fontWeight="bold" text={thirdValue} />
        </label>
        {#if recording}
            <NavigationInfo col={3} label={lc('speed')} labelFontSize={10} unit={speedParts?.[1]} value={speedParts ? speedParts[0] + '' : '-'} valueFontSize={19} />
        {/if}
        <NavigationControls col={recording ? 4 : 3} {recording} verticalAlignment="center" />
    </gridlayout>

    {#if pages.length}
        <pager
            disableAnimation={isEInk}
            height={pageHeight}
            items={pages}
            row={1}
            {selectedIndex}
            on:selectedIndexChange={onPageChange}>
            <Template let:item>
                <gridlayout>
                    {#if $pageComponents[item.id]}
                        <svelte:component this={$pageComponents[item.id]} height={pageHeight} padding="0 16" />
                    {/if}
                </gridlayout>
            </Template>
        </pager>
        <!-- inset like the figures above it: the pager's own margin is not honoured on Android -->
        <absolutelayout class="nav-dock-hairline" row={1} />
        <stacklayout horizontalAlignment="center" orientation="horizontal" row={2} verticalAlignment="center">
            {#each pages as page, index (page.id)}
                <!-- a dot, the page's own is a pill; outlined and filled squares on e-ink, where there is no colour to tell them by -->
                <absolutelayout
                    backgroundColor={index === selectedIndex ? (isEInk ? colorOnSurface : colorPrimary) : isEInk ? 'transparent' : colorOutline}
                    borderColor={isEInk ? colorOnSurface : 'transparent'}
                    borderRadius={isEInk ? 0 : 3}
                    borderWidth={isEInk ? 1.5 : 0}
                    height={6}
                    margin="0 3"
                    width={index === selectedIndex && !isEInk ? 18 : 6}
                    on:tap={() => navigationPage.set(page.id)} />
            {/each}
        </stacklayout>
    {/if}
</Surface>
