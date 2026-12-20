<script lang="ts">
    // A followed train or trip in detail: its state in words, each train with its times and its track, the change card between two trains,
    // and on the map the train's path, its stops and where it is. No feed gives a position, so the mark is estimated from the times and the delays.
    import { showError } from '@shared/utils/showError';
    import dayjs from 'dayjs';
    import { onDestroy, onMount } from 'svelte';
    import Button from '~/components/ui/Button.svelte';
    import PageHeader from '~/components/ui/PageHeader.svelte';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import ChangeCard from '~/features/trains/ChangeCard.svelte';
    import LineChip from '~/features/trains/LineChip.svelte';
    import TrackTile from '~/features/trains/TrackTile.svelte';
    import TransitousAttribution from '~/features/trains/TransitousAttribution.svelte';
    import { trainFollowService } from '~/features/trains/TrainFollowService';
    import { type TransitousLeg, transitousService } from '~/features/trains/TransitousService';
    import { buildFollowedCards, legRowsOf } from '~/features/trains/followed';
    import { replanFromChange } from '~/features/trains/followedActions';
    import { statusPill } from '~/features/trains/followedLabels';
    import { type TrainPosition, stopsOfLeg } from '~/features/trains/livePosition';
    import { clearTrainOnMap, showTrainOnMap, updateTrainOnMap } from '~/features/trains/trainOnMap';
    import { lc } from '~/helpers/locale';
    import { showSnack } from '~/utils/ui';
    import { classes } from '~/components/ui/classes';
    import { colors, fonts } from '~/variables';

    export let followId: string;
    export let onBack: () => void = null;

    // the mark moves with the clock, the times of the trip change by the minute
    const TICK = 15 * 1000;
    const { followed } = trainFollowService;

    $: ({ colorOnSurfaceVariant } = $colors);
    let now = Date.now();
    let trips: Record<string, TransitousLeg> = {};
    let activeTripId: string = null;
    let position: TrainPosition;
    let timer: ReturnType<typeof setInterval>;

    $: follow = $followed.follows.find((candidate) => candidate.id === followId);
    $: model = $followed.models[followId];
    $: card = follow ? buildFollowedCards([follow], model ? { [followId]: model } : {}, now)[0] : undefined;
    $: legs = follow ? legRowsOf(follow, model) : [];
    $: pill = card ? statusPill(card) : undefined;
    $: activeStops = activeTripId && trips[activeTripId] ? stopsOfLeg(trips[activeTripId]) : [];
    $: positionText = describe(position, activeStops);

    function describe(estimate: TrainPosition | undefined, stops: { name?: string }[]) {
        if (!estimate) {
            return '';
        }
        const name = stops[estimate.stopIndex]?.name ?? '';
        switch (estimate.phase) {
            case 'beforeDeparture':
                return lc('followed_position_not_left');
            case 'atStop':
                return lc('followed_position_stopped', name);
            case 'moving':
                return lc('followed_position_moving', name);
            default:
                return lc('followed_arrived');
        }
    }

    function showLeg(tripId: string, fit = true) {
        const trip = trips[tripId];
        if (!trip) {
            return;
        }
        activeTripId = tripId;
        position = showTrainOnMap(trip, { fit });
    }

    async function load() {
        const wanted = legs.map((leg) => leg.tripId);
        await Promise.all(
            wanted.map(async (tripId) => {
                try {
                    const trip = await transitousService.getTrip(tripId);
                    if (trip) {
                        trips = { ...trips, [tripId]: trip };
                    }
                } catch (error) {
                    // the page is as good without the stops: the times are in the follow
                    DEV_LOG && console.error('FollowedTrain.load', tripId, error);
                }
            })
        );
        const current = legs[card?.legIndex ?? 0];
        if (current && !activeTripId) {
            showLeg(current.tripId);
        }
    }

    function stop() {
        trainFollowService.unfollow(followId);
        showSnack({ message: lc('train_unfollowed') });
        onBack?.();
    }
    async function replan(legIndex: number) {
        try {
            if (follow?.kind === 'itinerary') {
                await replanFromChange(follow, legIndex);
            }
        } catch (error) {
            showError(error);
        }
    }

    onMount(() => {
        load();
        timer = setInterval(() => {
            now = Date.now();
            if (activeTripId) {
                position = updateTrainOnMap(now);
            }
        }, TICK);
    });
    onDestroy(() => {
        clearInterval(timer);
        clearTrainOnMap();
    });
</script>

<gridlayout rows="auto,*,auto">
    <PageHeader {onBack} subtitle={follow?.kind === 'itinerary' ? lc('followed_trains') : (card?.from ?? lc('followed_trains'))} title={card?.title ?? ''}>
        <RoundButton col={2} icon="phf-bell-ringing" iconFontFamily={$fonts.phf} onTap={stop} selected={true} size="bar" />
    </PageHeader>
    <scrollview id="scrollView" row={1}>
        <stacklayout padding="0 16 12 16">
            {#if pill}
                <stacklayout marginBottom={8} orientation="horizontal">
                    <label class={classes('followed-status', pill.kind)} text={pill.text} verticalAlignment="middle" />
                    <label class="transit-sub" marginLeft={8} text={lc('followed_updated', card?.fetchedAtMillis ? dayjs(card.fetchedAtMillis).format('HH:mm') : '–')} verticalAlignment="middle" />
                </stacklayout>
            {/if}
            {#each legs as leg, index (leg.tripId)}
                <gridlayout class="followed-card" columns="*,auto" margin="0 0 8 0">
                    <stacklayout>
                        <stacklayout orientation="horizontal">
                            <LineChip color={leg.chip.color} fontSize={13} height={24} marginRight={6} name={leg.chip.name} textColor={leg.chip.textColor} />
                            <label class="transit-sub" text={leg.chip.number ?? ''} verticalAlignment="middle" />
                        </stacklayout>
                        <stacklayout marginTop={8} orientation="horizontal">
                            <label class="transit-train-time" fontSize={18} text={leg.departureMillis ? dayjs(leg.departureMillis).format('HH:mm') : '–'} />
                            <label class="followed-title" fontSize={16} lineBreak="end" marginLeft={8} maxLines={1} text={leg.from} verticalAlignment="middle" />
                        </stacklayout>
                        <stacklayout marginTop={4} orientation="horizontal">
                            <label class="transit-train-time" fontSize={18} text={dayjs(leg.arrivalMillis).format('HH:mm')} />
                            <label class="transit-sub" marginLeft={6} text={dayjs(leg.scheduledArrivalMillis).format('HH:mm')} textDecoration="line-through" verticalAlignment="middle" visibility={leg.arrivalMillis !== leg.scheduledArrivalMillis ? 'visible' : 'collapse'} />
                            <label class="followed-title" fontSize={16} lineBreak="end" marginLeft={8} maxLines={1} text={leg.to} verticalAlignment="middle" />
                        </stacklayout>
                        <Button
                            horizontalAlignment="left"
                            icon="ph-map-pin"
                            kind={activeTripId === leg.tripId ? 'filled' : 'tonal'}
                            label={lc('transit_show_on_map')}
                            marginTop={10}
                            onTap={() => showLeg(leg.tripId)}
                            size="small" />
                        {#if activeTripId === leg.tripId && positionText}
                            <label class="transit-sub" marginTop={8} text={positionText} textWrap={true} />
                            <label class="transit-sub" color={colorOnSurfaceVariant} fontSize={11} text={lc('followed_position_estimated')} textWrap={true} />
                        {/if}
                    </stacklayout>
                    <TrackTile caption={follow?.kind === 'arrival' ? lc('followed_arrive') : lc('followed_track')} col={1} dim={leg.cancelled} height={72} value={follow?.kind === 'arrival' ? leg.arrivalTrack : leg.track} width={64} />
                </gridlayout>
                {#if leg.change}
                    <ChangeCard change={leg.change} margin="0 0 8 0" onReplan={() => replan(index)} />
                {/if}
            {/each}
        </stacklayout>
    </scrollview>
    <TransitousAttribution live={true} row={2} />
</gridlayout>
