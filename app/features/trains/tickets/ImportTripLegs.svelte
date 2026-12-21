<script lang="ts">
    // The trains of a trip as the import sheet reads them: train, times, seats, codes, whether the live data has it, the change between two.
    import dayjs from 'dayjs';
    import LineChip from '~/features/trains/LineChip.svelte';
    import { type TicketTrip, connectionMinutes, legArrivalOf } from '~/features/trains/tickets/ticketLegs';
    import { seatLineOf } from '~/features/trains/tickets/ticketLabels';
    import { seatSummary } from '~/features/trains/tickets/ticketPager';
    import { lc } from '~/helpers/locale';
    import { colors } from '~/variables';

    export let trip: TicketTrip;
    /** per train of the trip: it is in the live data */
    export let found: boolean[];

    $: ({ colorPrimary, colorTertiary } = $colors);

    const clock = (millis: number) => dayjs(millis).format('HH:mm');
    const plural = (count: number, one: string, many: string) => lc(count === 1 ? one : many, count);
</script>

<stacklayout {...$$restProps}>
    {#each trip.legs as leg, index (leg.key)}
        <stacklayout class="followed-card" margin="0 16 4 16">
            <gridlayout columns="auto,auto,*,auto">
                <LineChip name={leg.product ?? leg.trainNumber ?? ''} color={null} fontSize={13} height={24} marginRight={6} verticalAlignment="middle" />
                <label class="transit-sub" col={1} text={leg.trainNumber ?? ''} verticalAlignment="middle" />
                <label
                    class="transit-sub"
                    col={3}
                    color={found[index] ? colorPrimary : colorTertiary}
                    text={found[index] ? lc('ticket_live_found') : lc('ticket_train_not_found')}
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
            {#if !found[index]}
                <label class="transit-sub" color={colorTertiary} marginTop={4} text={lc('ticket_not_found_hint', `${leg.product ?? ''} ${leg.trainNumber ?? ''}`.trim())} textWrap={true} />
            {/if}
        </stacklayout>
        {#if index < trip.legs.length - 1}
            <label class="transit-sub" margin="0 16 4 20" text={lc('ticket_change_at', leg.to, connectionMinutes(trip, index))} />
        {/if}
    {/each}
</stacklayout>
