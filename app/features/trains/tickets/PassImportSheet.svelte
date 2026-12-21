<script lang="ts">
    // What a share of passes holds, before anything is kept: the trip, per train its seats, how many codes and whether the live data has it.
    // The choice (follow the trip, keep the tickets only) is the sheet's result.
    import { closeBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte';
    import dayjs from 'dayjs';
    import Button from '~/components/ui/Button.svelte';
    import { SHEET_HANDLE_SPACE } from '~/components/ui/metrics';
    import ImportTripLegs from '~/features/trains/tickets/ImportTripLegs.svelte';
    import type { TripEntry } from '~/features/trains/tickets/importSelection';
    import { type TicketTrip, tripTitle } from '~/features/trains/tickets/ticketLegs';
    import { seatSummary } from '~/features/trains/tickets/ticketPager';
    import { lc } from '~/helpers/locale';
    import { colors, fonts } from '~/variables';

    export let entries: TripEntry[];
    export let ignoredLines: string[] = [];
    export let canFollow = true;

    $: ({ colorOnSurfaceVariant, colorPrimary } = $colors);

    const travellersOf = (trip: TicketTrip) => Math.max(...trip.legs.map((leg) => seatSummary(leg).travellers));
    const plural = (count: number, one: string, many: string) => lc(count === 1 ? one : many, count);

    function subtitleOf(trip: TicketTrip) {
        const changes = trip.legs.length - 1;
        return [
            dayjs(trip.legs[0].departureMillis).format('ddd D MMM'),
            tripTitle(trip),
            changes ? plural(changes, 'ticket_change_one', 'ticket_changes_n') : '',
            plural(travellersOf(trip), 'ticket_traveller_one', 'ticket_travellers_n')
        ]
            .filter(Boolean)
            .join(' · ');
    }
    const choose = (choice: 'follow' | 'keep') => closeBottomSheet(choice);
</script>

<gesturerootview rows="auto,auto,auto,auto">
    <scrollview id="scrollView" row={1}>
        <stacklayout paddingBottom={8}>
            {#each entries as { found, trip }}
                <gridlayout class="followed-card" columns="auto,*" margin="{trip === entries[0].trip ? SHEET_HANDLE_SPACE : 4} 16 8 16">
                    <label color={colorPrimary} fontFamily={$fonts.ph} fontSize={26} marginRight={10} text="ph-ticket" verticalAlignment="top" />
                    <stacklayout col={1}>
                        <label class="followed-title" text={lc('ticket_import_title')} />
                        <label class="transit-sub" text={subtitleOf(trip)} textWrap={true} />
                    </stacklayout>
                </gridlayout>
                <ImportTripLegs {found} {trip} />
            {/each}
            {#each ignoredLines as line}
                <label class="transit-sub" color={colorOnSurfaceVariant} margin="4 20 0 20" text={line} textWrap={true} />
            {/each}
        </stacklayout>
    </scrollview>
    <stacklayout margin="8 16 0 16" row={2}>
        {#if canFollow}
            <Button horizontalAlignment="stretch" icon="ph-bell" kind="filled" label={lc('ticket_follow_trip')} onTap={() => choose('follow')} />
        {/if}
        <Button horizontalAlignment="stretch" icon="ph-ticket" kind={canFollow ? 'tonal' : 'filled'} label={lc('ticket_keep_only')} margin="8 0 0 0" onTap={() => choose('keep')} />
        <Button horizontalAlignment="stretch" kind="text" label={lc('cancel')} margin="4 0 16 0" onTap={() => closeBottomSheet()} />
    </stacklayout>
</gesturerootview>
