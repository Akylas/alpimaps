<script lang="ts">
    // One followed train or trip, as the list draws it: the line, the word on its state, the minutes left as the big number, the track in a tile, how far along
    // it is, and the change that follows when it has one. The card is the same for a train followed to a stop and for a whole trip.
    import dayjs from 'dayjs';
    import Button from '~/components/ui/Button.svelte';
    import { classes } from '~/components/ui/classes';
    import ChangeCard from '~/features/trains/ChangeCard.svelte';
    import LineChip from '~/features/trains/LineChip.svelte';
    import TrackTile from '~/features/trains/TrackTile.svelte';
    import type { FollowedCard } from '~/features/trains/followed';
    import { statusPill, timeLeft } from '~/features/trains/followedLabels';
    import { lc } from '~/helpers/locale';
    import { colors } from '~/variables';

    export let card: FollowedCard;
    export let now: number;
    export let onDetails: () => void;
    export let onStop: () => void;
    export let onReplan: () => void = null;
    /** the seats of each train of the trip, from its tickets */
    export let seats: { name: string; number?: string; color?: string; textColor?: string; text: string }[] = [];
    /** opens the tickets pager on the train being taken; none without tickets */
    export let onTickets: () => void = null;
    /** set when the notification of this train was swiped away: the way to bring it back */
    export let onShowNotification: () => void = null;

    $: ({ colorOnSurfaceVariant } = $colors);
    $: pill = statusPill(card);
    $: left = timeLeft(Math.max(0, Math.round((card.timeMillis - now) / 60000)));
    $: arrived = card.phase === 'arrived';
    $: caption = card.phase === 'waiting' ? lc('followed_leaves_in') : lc('followed_arrives_in');
    $: late = card.timeMillis !== card.scheduledMillis;
    $: progress = Math.max(1, Math.min(99, card.progress ?? 0));
</script>

<stacklayout class="followed-card" {...$$restProps}>
    <gridlayout columns="*,auto">
        <stacklayout orientation="horizontal" verticalAlignment="middle">
            {#each card.chips as chip, index}
                {#if index}
                    <label color={colorOnSurfaceVariant} marginRight={4} text="→" verticalAlignment="middle" />
                {/if}
                <LineChip color={chip.color} fontSize={13} height={24} marginRight={6} name={chip.name} textColor={chip.textColor} />
            {/each}
            <label class="transit-sub" text={card.chips.length === 1 ? (card.chips[0].number ?? '') : ''} verticalAlignment="middle" />
        </stacklayout>
        <label class={classes('followed-status', pill.kind)} col={1} text={pill.text} verticalAlignment="middle" />
    </gridlayout>
    <label class="followed-title" lineBreak="end" marginTop={8} maxLines={2} text={card.title} />
    <gridlayout columns="*,auto" marginTop={6}>
        <stacklayout verticalAlignment="middle">
            <label class="transit-sub" text={arrived ? '' : card.phase === 'changeMissed' ? '' : caption} visibility={arrived || card.phase === 'changeMissed' ? 'collapse' : 'visible'} />
            <stacklayout orientation="horizontal" visibility={arrived || card.phase === 'changeMissed' ? 'collapse' : 'visible'}>
                <label class="followed-big" text={left.value} />
                <label class="transit-sub" fontSize={16} marginLeft={4} text={left.unit} verticalAlignment="bottom" />
            </stacklayout>
            <stacklayout marginTop={2} orientation="horizontal">
                <label class="transit-train-time" fontSize={18} text={dayjs(card.timeMillis).format('HH:mm')} />
                <label class="transit-sub" marginLeft={6} text={dayjs(card.scheduledMillis).format('HH:mm')} textDecoration="line-through" verticalAlignment="middle" visibility={late ? 'visible' : 'collapse'} />
            </stacklayout>
        </stacklayout>
        <TrackTile caption={card.trackIsArrival ? lc('followed_arrive') : lc('followed_track')} col={1} dim={card.status === 'cancelled'} value={card.track} />
    </gridlayout>
    <gridlayout class="followed-bar" columns="{progress}*,{100 - progress}*" marginTop={12} visibility={card.progress === null ? 'collapse' : 'visible'}>
        <stacklayout class="followed-bar-done" />
    </gridlayout>
    <gridlayout columns="*,*" marginTop={4}>
        <label class="transit-sub" lineBreak="end" maxLines={1} text={card.from ?? ''} />
        <label class="transit-sub" col={1} lineBreak="end" maxLines={1} text={card.to ?? ''} textAlignment="right" />
    </gridlayout>
    {#if card.change}
        <ChangeCard change={card.change} marginTop={12} {onReplan} />
    {/if}
    {#each seats as seat}
        <stacklayout marginTop={6} orientation="horizontal">
            <LineChip color={seat.color} fontSize={11} height={20} marginRight={6} name={seat.name} textColor={seat.textColor} verticalAlignment="middle" />
            <label class="transit-sub" lineBreak="end" maxLines={1} text={seat.text} verticalAlignment="middle" />
        </stacklayout>
    {/each}
    {#if onTickets}
        <Button horizontalAlignment="stretch" icon="ph-qr-code" kind="filled" label={lc('tickets')} margin="12 0 0 0" onTap={onTickets} />
    {/if}
    {#if onShowNotification}
        <Button horizontalAlignment="stretch" icon="ph-bell-ringing" kind="outline" label={lc('followed_show_notification')} margin="12 0 0 0" onTap={onShowNotification} />
    {/if}
    <gridlayout columns="*,*" marginTop={12}>
        <Button icon="ph-caret-right" kind="tonal" label={lc('followed_details')} marginRight={4} onTap={onDetails} />
        <Button col={1} icon="ph-bell-slash" kind="outline" label={lc('followed_stop')} marginLeft={4} onTap={onStop} />
    </gridlayout>
</stacklayout>
