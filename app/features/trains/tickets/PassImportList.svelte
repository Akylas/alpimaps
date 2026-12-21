<script lang="ts">
    // Passes that make several trips, on several dates (docs/design/redesign-v8, `transit-import-multi`): the trips grouped under the day of their first
    // train, each with a tick; the buttons act on the ticked ones. A trip opens to show its trains, as the single-trip sheet does. The header and the
    // buttons are fixed, the list scrolls.
    import { closeBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte';
    import { AccessibilityRole, AccessibilityState } from '@nativescript/core';
    import dayjs from 'dayjs';
    import Button from '~/components/ui/Button.svelte';
    import { SHEET_HANDLE_SPACE } from '~/components/ui/metrics';
    import LineChip from '~/features/trains/LineChip.svelte';
    import ImportTripLegs from '~/features/trains/tickets/ImportTripLegs.svelte';
    import { type TripEntry, defaultSelected, groupByDate, summaryOf, tripKeyOf, tripNotes } from '~/features/trains/tickets/importSelection';
    import { type TicketTrip, legArrivalOf, tripTitle } from '~/features/trains/tickets/ticketLegs';
    import { seatSummary } from '~/features/trains/tickets/ticketPager';
    import { formatDuration } from '~/helpers/formatter';
    import { lc } from '~/helpers/locale';
    import { colors, fonts, screenHeightDips } from '~/variables';

    export let entries: TripEntry[];
    /** the passes read that are train tickets */
    export let passCount: number;
    /** the trips already over, left out */
    export let leftOut: TicketTrip[] = [];
    export let ignoredLines: string[] = [];
    export let canFollow = true;

    const now = Date.now();
    $: ({ colorOnSurfaceVariant, colorPrimary, colorTertiary } = $colors);

    let selected = defaultSelected(entries);
    let opened: Record<string, boolean> = {};
    let showLeftOut = false;

    $: groups = groupByDate(entries, now);
    $: summary = summaryOf(entries, passCount, now);
    $: allTicked = selected.length === entries.length;

    const plural = (count: number, one: string, many: string) => lc(count === 1 ? one : many, count);
    const clock = (millis: number) => dayjs(millis).format('HH:mm');
    const travellersOf = (trip: TicketTrip) => Math.max(...trip.legs.map((leg) => seatSummary(leg).travellers));
    const codesOf = (trip: TicketTrip) => trip.legs.reduce((sum, leg) => sum + leg.codes.length, 0);
    const daysAway = (days: number) => (days <= 0 ? lc('ticket_today') : days === 1 ? lc('ticket_tomorrow') : lc('ticket_in_days', days));

    function toggle(key: string) {
        selected = selected.includes(key) ? selected.filter((candidate) => candidate !== key) : [...selected, key];
    }
    function toggleAll() {
        selected = allTicked ? [] : entries.map((entry) => tripKeyOf(entry.trip));
    }
    const open = (key: string) => (opened = { ...opened, [key]: !opened[key] });
    const choose = (choice: 'follow' | 'keep') => closeBottomSheet({ choice, selected });

    function noteText(note: ReturnType<typeof tripNotes>[number]) {
        switch (note.kind) {
            case 'notFound':
                return lc('ticket_not_found_hint', note.trains.join(', '));
            case 'far':
                return lc('ticket_note_far', dayjs(note.armAtMillis).format('ddd D MMM'));
            default:
                return lc(note.adds ? 'ticket_note_adds' : 'ticket_note_same');
        }
    }
    const noteIcon = (kind: string) => (kind === 'notFound' ? 'ph-warning' : kind === 'far' ? 'ph-bell-ringing' : 'ph-ticket');

    // the list takes what its cards need, up to the part of the sheet that is left under a fixed header and fixed buttons (the sheet stays under 90 % of the screen)
    $: listHeight = Math.min(
        groups.length * 36 +
            entries.reduce((sum, entry) => sum + 124 + tripNotes(entry, now).length * 44, 0) +
            Object.values(opened).filter(Boolean).length * 200 +
            (leftOut.length ? 40 : 0) +
            (showLeftOut ? leftOut.length * 44 : 0) +
            ignoredLines.length * 24,
        screenHeightDips * 0.9 - 330
    );
</script>

<gesturerootview rows="auto,auto,auto">
    <stacklayout marginTop={SHEET_HANDLE_SPACE} row={0}>
        <gridlayout class="followed-card" columns="auto,*" margin="0 16 0 16">
            <label color={colorPrimary} fontFamily={$fonts.ph} fontSize={26} marginRight={10} text="ph-ticket" verticalAlignment="top" />
            <stacklayout col={1}>
                <label class="followed-title" text={lc('ticket_import_title_n', summary.trips)} />
                <label
                    class="transit-sub"
                    text={[
                        plural(summary.passes, 'ticket_pass_one', 'ticket_passes_n'),
                        plural(summary.dates, 'ticket_date_one', 'ticket_dates_n'),
                        plural(summary.travellers, 'ticket_traveller_one', 'ticket_travellers_n')
                    ].join(' · ')}
                    textWrap={true} />
            </stacklayout>
        </gridlayout>
        <gridlayout columns="*,auto" margin="10 20 4 20">
            <label class="transit-sub" text={lc('ticket_selected_of', selected.length, entries.length)} verticalAlignment="middle" />
            <label
                accessibilityRole={AccessibilityRole.Button}
                col={1}
                color={colorPrimary}
                fontWeight="bold"
                padding="6 0 6 12"
                text={lc(allTicked ? 'ticket_select_none' : 'ticket_select_all')}
                on:tap={toggleAll} />
        </gridlayout>
    </stacklayout>
    <scrollview id="scrollView" height={listHeight} row={1}>
        <stacklayout paddingBottom={8}>
            {#each groups as group (group.dayMillis)}
                <label class="transit-sub" fontWeight="bold" margin="8 20 4 20" text={`${dayjs(group.dayMillis).format('ddd D MMM')} · ${daysAway(group.daysAway)}`.toUpperCase()} />
                {#each group.entries as entry (tripKeyOf(entry.trip))}
                    {@const key = tripKeyOf(entry.trip)}
                    {@const ticked = selected.includes(key)}
                    <stacklayout class="followed-card" margin="0 16 8 16">
                        <gridlayout columns="auto,*,auto">
                            <label
                                accessibilityLabel={tripTitle(entry.trip)}
                                accessibilityRole={AccessibilityRole.Checkbox}
                                accessibilityState={ticked ? AccessibilityState.Checked : AccessibilityState.Unchecked}
                                color={ticked ? colorPrimary : colorOnSurfaceVariant}
                                fontFamily={ticked ? $fonts.phf : $fonts.ph}
                                fontSize={24}
                                padding="2 12 2 0"
                                text={ticked ? 'phf-check-square' : 'ph-square'}
                                verticalAlignment="top"
                                on:tap={() => toggle(key)} />
                            <stacklayout col={1} on:tap={() => open(key)}>
                                <label class="followed-title" fontSize={16} lineBreak="end" maxLines={2} text={tripTitle(entry.trip)} />
                                <label
                                    class="transit-sub"
                                    text={[
                                        `${clock(entry.trip.legs[0].departureMillis)} → ${clock(legArrivalOf(entry.trip.legs[entry.trip.legs.length - 1]))}`,
                                        formatDuration((legArrivalOf(entry.trip.legs[entry.trip.legs.length - 1]) - entry.trip.legs[0].departureMillis) / 1000),
                                        entry.trip.legs.length > 1 ? plural(entry.trip.legs.length - 1, 'ticket_change_one', 'ticket_changes_n') : lc('ticket_direct')
                                    ].join(' · ')} />
                                <stacklayout marginTop={4} orientation="horizontal">
                                    {#each entry.trip.legs as leg (leg.key)}
                                        <LineChip name={leg.product ?? leg.trainNumber ?? ''} color={null} fontSize={11} height={20} marginRight={4} verticalAlignment="middle" />
                                    {/each}
                                    <label
                                        class="transit-sub"
                                        marginLeft={4}
                                        text={[plural(travellersOf(entry.trip), 'ticket_traveller_one', 'ticket_travellers_n'), plural(codesOf(entry.trip), 'ticket_code_one', 'ticket_codes_n')].join(
                                            ' · '
                                        )}
                                        verticalAlignment="middle" />
                                </stacklayout>
                            </stacklayout>
                            <label
                                accessibilityLabel={lc('followed_details')}
                                col={2}
                                color={colorOnSurfaceVariant}
                                fontFamily={$fonts.ph}
                                fontSize={20}
                                padding="2 0 2 8"
                                text={opened[key] ? 'ph-caret-up' : 'ph-caret-down'}
                                verticalAlignment="top"
                                on:tap={() => open(key)} />
                        </gridlayout>
                        {#each tripNotes(entry, now) as note}
                            <label class="transit-sub" color={note.kind === 'notFound' ? colorTertiary : colorOnSurfaceVariant} marginTop={6} textWrap={true}>
                                <span fontFamily={$fonts.ph} text={`${noteIcon(note.kind)} `} />
                                <span text={noteText(note)} />
                            </label>
                        {/each}
                        {#if opened[key]}
                            <ImportTripLegs found={entry.found} marginTop={8} trip={entry.trip} />
                        {/if}
                    </stacklayout>
                {/each}
            {/each}
            {#if leftOut.length}
                <gridlayout columns="auto,*,auto" margin="4 20 4 20" on:tap={() => (showLeftOut = !showLeftOut)}>
                    <label class="transit-sub" fontFamily={$fonts.ph} marginRight={6} text="ph-clock-counter-clockwise" verticalAlignment="middle" />
                    <label class="transit-sub" col={1} text={lc('ticket_import_passed', leftOut.length)} verticalAlignment="middle" />
                    <label class="transit-sub" col={2} fontFamily={$fonts.ph} text={showLeftOut ? 'ph-caret-up' : 'ph-caret-right'} verticalAlignment="middle" />
                </gridlayout>
                {#if showLeftOut}
                    {#each leftOut as trip (tripKeyOf(trip))}
                        <label class="transit-sub" margin="0 20 4 36" opacity={0.7} text={`${dayjs(trip.legs[0].departureMillis).format('ddd D MMM')} · ${tripTitle(trip)}`} textWrap={true} />
                    {/each}
                {/if}
            {/if}
            {#each ignoredLines as line}
                <label class="transit-sub" color={colorOnSurfaceVariant} margin="4 20 0 20" text={line} textWrap={true} />
            {/each}
        </stacklayout>
    </scrollview>
    <stacklayout margin="8 16 0 16" row={2}>
        {#if canFollow}
            <Button
                disabled={!selected.length}
                horizontalAlignment="stretch"
                icon="ph-bell"
                kind="filled"
                label={plural(selected.length, 'ticket_follow_one', 'ticket_follow_n')}
                onTap={() => selected.length && choose('follow')} />
        {/if}
        <Button
            disabled={!selected.length}
            horizontalAlignment="stretch"
            icon="ph-ticket"
            kind={canFollow ? 'tonal' : 'filled'}
            label={lc('ticket_keep_only')}
            margin="8 0 0 0"
            onTap={() => selected.length && choose('keep')} />
        <Button horizontalAlignment="stretch" kind="text" label={lc('cancel')} margin="4 0 16 0" onTap={() => closeBottomSheet()} />
    </stacklayout>
</gesturerootview>
