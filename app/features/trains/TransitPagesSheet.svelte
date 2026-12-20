<script lang="ts">
    // One sheet whose pages slide (COMPONENTS.md, "Sheet with pages"): the root is a stop or a station, a tapped line pushes the line page, then the timetable and stop pages.
    // A page takes `onBack` (null on the root) and `onPush(page)`, never navigates nor closes the sheet, and draws on the main map through `lineOnMap`, never its own `<massifmap>`.
    import { onDestroy } from 'svelte';
    import PageStack from '~/components/ui/PageStack.svelte';
    import type { PageSpec } from '~/components/ui/pageSlide';
    import SettingsSheet from '~/components/ui/SettingsSheet.svelte';
    import FollowedTrain from '~/features/trains/FollowedTrain.svelte';
    import FollowedTrains from '~/features/trains/FollowedTrains.svelte';
    import LineDetails from '~/features/trains/LineDetails.svelte';
    import LineTimesheet from '~/features/trains/LineTimesheet.svelte';
    import RailStationBottomSheet from '~/features/trains/RailStationBottomSheet.svelte';
    import StopLinesBottomSheet from '~/features/trains/StopLinesBottomSheet.svelte';
    import { clearLineOnMap } from '~/features/trains/lineOnMap';
    import { TRANSIT_SHEET_HEIGHT_RATIO, type TransitPage, reserveTransitSheetRoom } from '~/features/trains/transitSheet';

    export let root: TransitPage;

    let pages: PageStack;

    function isTransitPage(page: PageSpec): page is TransitPage {
        return page.id === 'stop' || page.id === 'station' || page.id === 'line' || page.id === 'timetable' || page.id === 'followed' || page.id === 'followedTrain';
    }

    const releaseRoom = reserveTransitSheetRoom();
    onDestroy(() => {
        releaseRoom();
        clearLineOnMap();
    });
</script>

<SettingsSheet heightRatio={TRANSIT_SHEET_HEIGHT_RATIO} onBack={() => pages?.back() ?? false} {...$$restProps}>
    <PageStack bind:this={pages} {root} let:back let:page let:push>
        {#if isTransitPage(page)}
            {#if page.id === 'stop'}
                <StopLinesBottomSheet name={page.name} onBack={back} onPush={push} position={page.position} />
            {:else if page.id === 'station'}
                <RailStationBottomSheet arrivals={page.arrivals} name={page.name} onBack={back} onPush={push} position={page.position} />
            {:else if page.id === 'line'}
                <LineDetails directionIndex={page.directionIndex} line={page.line} onBack={back} onPush={push} position={page.position} />
            {:else if page.id === 'followed'}
                <FollowedTrains onBack={back} onPush={push} open={page.open} />
            {:else if page.id === 'followedTrain'}
                <FollowedTrain followId={page.followId} onBack={back} />
            {:else if page.id === 'timetable'}
                <LineTimesheet directionIndex={page.directionIndex} line={page.line} onBack={back} onPush={push} position={page.position} stopId={page.stopId} stopName={page.stopName} />
            {/if}
        {/if}
    </PageStack>
</SettingsSheet>
