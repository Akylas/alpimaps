<script lang="ts">
    // What a share of passes holds, before anything is kept: the trip, per train its seats, how many codes and whether the live data has it.
    // The choice (follow the trip, keep the tickets only) is the sheet's result.
    import { closeBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte';
    import dayjs from 'dayjs';
    import Button from '~/components/ui/Button.svelte';
    import { SHEET_HANDLE_SPACE } from '~/components/ui/metrics';
    import LineChip from '~/features/trains/LineChip.svelte';
    import { type TicketTrip, connectionMinutes, legArrivalOf, tripTitle } from '~/features/trains/tickets/ticketLegs';
    import { seatLineOf } from '~/features/trains/tickets/ticketLabels';
    import { seatSummary } from '~/features/trains/tickets/ticketPager';
    import { lc } from '~/helpers/locale';
    import { colors, fonts } from '~/variables';

    export let trips: TicketTrip[];
    /** by leg key: the train is in the live data */
    export let found: Record<string, boolean>;
    export let ignoredLines: string[] = [];
    export let canFollow = true;

    $: ({ colorOnSurfaceVariant, colorPrimary, colorTertiary } = $colors);

    const clock = (millis: number) => dayjs(millis).format('HH:mm');
    const travellersOf = (trip: TicketTrip) => Math.max(...trip.legs.map((leg) => seatSummary(leg).travellers));
    const codesOf = (trip: TicketTrip) => trip.legs.reduce((sum, leg) => sum + leg.codes.length, 0);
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
            {#each trips as trip}
                <gridlayout class="followed-card" columns="auto,*" margin="{trip === trips[0] ? SHEET_HANDLE_SPACE : 4} 16 8 16">
                    <label color={colorPrimary} fontFamily={$fonts.ph} fontSize={26} marginRight={10} text="ph-ticket" verticalAlignment="top" />
                    <stacklayout col={1}>
                        <label class="followed-title" text={lc('ticket_import_title')} />
                        <label class="transit-sub" text={subtitleOf(trip)} textWrap={true} />
                    </stacklayout>
                </gridlayout>
                {#each trip.legs as leg, index (leg.key)}
                    <stacklayout class="followed-card" margin="0 16 4 16">
                        <gridlayout columns="auto,auto,*,auto">
                            <LineChip name={leg.product ?? leg.trainNumber ?? ''} color={null} fontSize={13} height={24} marginRight={6} verticalAlignment="middle" />
                            <label class="transit-sub" col={1} text={leg.trainNumber ?? ''} verticalAlignment="middle" />
                            <label
                                class="transit-sub"
                                col={3}
                                color={found[leg.key] ? colorPrimary : colorTertiary}
                                text={found[leg.key] ? lc('ticket_live_found') : lc('ticket_train_not_found')}
                                verticalAlignment="middle" />
                        </gridlayout>
                        <label class="followed-title" fontSize={16} marginTop={6} text={`${leg.from} ${clock(leg.departureMillis)} → ${leg.to} ${clock(legArrivalOf(leg))}`} textWrap={true} />
                        <label
                            class="transit-sub"
                            marginTop={2}
                            text={[seatLineOf(leg), plural(leg.codes.length, 'ticket_code_one', 'ticket_codes_n'), plural(seatSummary(leg).travellers, 'ticket_traveller_one', 'ticket_travellers_n')]
                                .filter(Boolean)
                                .join(' · ')}
                            textWrap={true} />
                        {#if !found[leg.key]}
                            <label class="transit-sub" color={colorTertiary} marginTop={4} text={lc('ticket_not_found_hint', `${leg.product ?? ''} ${leg.trainNumber ?? ''}`.trim())} textWrap={true} />
                        {/if}
                    </stacklayout>
                    {#if index < trip.legs.length - 1}
                        <label class="transit-sub" margin="0 16 4 20" text={lc('ticket_change_at', leg.to, connectionMinutes(trip, index))} />
                    {/if}
                {/each}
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
