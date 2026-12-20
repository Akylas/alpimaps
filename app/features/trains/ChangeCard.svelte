<script lang="ts">
    // The change between two trains of a followed trip, one card in the app, the widget and the notifications: where you arrive, where you leave
    // from, and the minutes you have. A leaving track that changed fills its tile, a train you lost is dimmed and can be planned again.
    import dayjs from 'dayjs';
    import Button from '~/components/ui/Button.svelte';
    import { classes } from '~/components/ui/classes';
    import LineChip from '~/features/trains/LineChip.svelte';
    import TrackTile from '~/features/trains/TrackTile.svelte';
    import type { FollowedChange } from '~/features/trains/followed';
    import { lc } from '~/helpers/locale';
    import { colors, fonts } from '~/variables';

    export let change: FollowedChange;
    /** the card of a train lost can plan again from the station */
    export let onReplan: () => void = null;

    $: ({ colorOnSurfaceVariant } = $colors);
    $: lost = change.state === 'missed' || change.state === 'cancelled';
    $: trackChanged = !!change.leaveTrackWas && !lost;
    $: pill =
        change.state === 'cancelled'
            ? lc('cancelled')
            : change.state === 'missed'
              ? lc('followed_pill_missed')
              : change.state === 'risk'
                ? lc('followed_pill_risk', change.minutes, change.scheduledMinutes)
                : lc('followed_pill_minutes', change.minutes);
    $: nextName = [change.next.name, change.next.number].filter(Boolean).join(' ');
    $: hint =
        change.state === 'cancelled'
            ? lc('followed_hint_cancelled', nextName)
            : change.state === 'missed'
              ? lc('followed_hint_missed', nextName, dayjs(change.leaveMillis).format('HH:mm'))
              : change.state === 'risk'
                ? lc('followed_hint_risk', change.arrivalDelay)
                : trackChanged && change.leaveTrack
                  ? lc('followed_hint_track_changed', change.leaveTrackWas, change.leaveTrack)
                  : change.arriveTrack && change.leaveTrack
                    ? lc('followed_hint_platform', change.arriveTrack, change.leaveTrack)
                    : lc('followed_hint_unknown');
</script>

<stacklayout class={classes('followed-change', change.state)} {...$$restProps}>
    <gridlayout columns="auto,*,auto">
        <label color={colorOnSurfaceVariant} fontFamily={$fonts.ph} fontSize={18} text="ph-swap" verticalAlignment="middle" />
        <label class="followed-row-title" col={1} lineBreak="end" marginLeft={8} maxLines={1} text={lc('followed_change_at', change.station)} verticalAlignment="middle" />
        <label class={classes('followed-status', change.state === 'ok' ? '' : change.state)} col={2} text={pill} verticalAlignment="middle" />
    </gridlayout>
    <gridlayout columns="*,28,*" height={72} marginTop={10}>
        <TrackTile caption="{lc('followed_arrive')} {dayjs(change.arriveMillis).format('HH:mm')}" height={72} value={change.arriveTrack} width="auto" />
        <label col={1} fontFamily={$fonts.ph} fontSize={18} text="ph-arrow-right" textAlignment="center" verticalAlignment="middle" color={colorOnSurfaceVariant} />
        <TrackTile
            caption="{lc('followed_leave')} {dayjs(change.leaveMillis).format('HH:mm')}"
            col={2}
            dim={lost}
            filled={trackChanged}
            height={72}
            value={change.leaveTrack}
            was={change.leaveTrackWas}
            width="auto" />
        <LineChip col={2} color={change.next.color} fontSize={10} height={18} horizontalAlignment="right" marginRight={6} marginTop={6} name={change.next.name} textColor={change.next.textColor} verticalAlignment="top" />
    </gridlayout>
    <label class="transit-sub" marginTop={8} text={hint} textWrap={true} />
    {#if lost && onReplan}
        <Button horizontalAlignment="stretch" icon="ph-path" label={lc('followed_replan')} marginTop={8} onTap={onReplan} />
    {/if}
</stacklayout>
