<script lang="ts">
    // A train, followed or not, or a followed journey, as a page of its own (v8, like the page of a place): a map window under the bar that
    // zooms and expands, then what to know: when it leaves or how late it is, the track, following it, its stops. No feed gives a position, so the
    // train on the map is where the times and the delays put it.
    import { AccessibilityRole } from '@nativescript/core';
    import { showError } from '@shared/utils/showError';
    import { goBack } from '@shared/utils/svelte/ui';
    import dayjs from 'dayjs';
    import { onDestroy, onMount } from 'svelte';
    import AppBar from '~/components/ui/AppBar.svelte';
    import AppBarItem from '~/components/ui/AppBarItem.svelte';
    import Button from '~/components/ui/Button.svelte';
    import PinnedMap from '~/components/ui/PinnedMap.svelte';
    import Progress from '~/components/ui/Progress.svelte';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import Surface from '~/components/ui/Surface.svelte';
    import ChangeCard from '~/features/trains/ChangeCard.svelte';
    import LineChip from '~/features/trains/LineChip.svelte';
    import TrackTile from '~/features/trains/TrackTile.svelte';
    import TrainMap from '~/features/trains/TrainMap.svelte';
    import { trainFollowService } from '~/features/trains/TrainFollowService';
    import { type TransitousLeg, type TransitousStopTime, splitTrainName, transitousService } from '~/features/trains/TransitousService';
    import { buildFollowedCards, legRowsOf } from '~/features/trains/followed';
    import { replanFromChange } from '~/features/trains/followedActions';
    import { timeLeft } from '~/features/trains/followedLabels';
    import { estimatePosition, pathBetweenStops, stopsOfLeg } from '~/features/trains/livePosition';
    import { departureItinerary, followIdOf, itineraryFollowId } from '~/features/trains/trainFollow';
    import { seatLineOf } from '~/features/trains/tickets/ticketLabels';
    import { legsForFollow } from '~/features/trains/tickets/ticketPager';
    import { showTicketsPage } from '~/features/trains/tickets/ticketActions';
    import { ticketService } from '~/features/trains/tickets/ticketService';
    import { trainFollowSupported } from '~/features/trains/trainFollowSupported';
    import { trainStatusOf } from '~/features/trains/trainStatus';
    import { type MapLeg, stopRowsOf } from '~/features/trains/trainStops';
    import { lc } from '~/helpers/locale';
    import { decompress } from '~/services/NetworkService';
    import { showSnack } from '~/utils/ui';
    import { MAX_FOLLOWS } from '~/features/trains/trainFollow';
    import { colors, fonts, windowInset } from '~/variables';

    /** a train followed (or a journey): everything comes from the follow */
    export let followId: string = null;
    /** a train picked on a board */
    export let tripId: string = null;
    export let stopTime: TransitousStopTime = null;
    export let arrivals = false;
    /** called when the page is left: the board it was picked from comes back */
    export let onLeave: () => void = null;

    const MAP_HEIGHT = 210;
    const TICK = 15 * 1000;
    const { followed, followedIds } = trainFollowService;

    $: ({ colorOnSurface, colorOnSurfaceVariant, colorPrimary, colorSurfaceContainerLow, colorTertiary } = $colors);

    let now = Date.now();
    let trips: Record<string, TransitousLeg> = {};
    let loading = true;
    let expanded = false;
    let map: TrainMap;
    let selectedStopId: string = null;
    let expandedLegs: Record<string, boolean> = {};
    let timer: ReturnType<typeof setInterval>;

    // ---- what is followed
    $: ownId = followId ?? (stopTime ? (arrivals ? followIdOf(stopTime) : trips[tripId] ? itineraryFollowId(departureItinerary(trips[tripId], stopTime.place)) : undefined) : undefined);
    $: follow = $followed.follows.find((candidate) => candidate.id === ownId);
    $: isFollowed = !!ownId && $followedIds.includes(ownId);
    $: model = follow ? $followed.models[follow.id] : undefined;
    $: card = follow ? buildFollowedCards([follow], model ? { [follow.id]: model } : {}, now)[0] : undefined;
    $: rows = follow ? legRowsOf(follow, model) : [];
    $: journey = follow?.kind === 'itinerary' && follow.legs.length > 1;

    // the trains of the page: the legs of a followed trip, else the one train
    $: refs = follow
        ? follow.kind === 'itinerary'
            ? follow.legs.map((leg) => ({ tripId: leg.tripId, fromStopId: leg.fromStopId, toStopId: leg.toStopId, name: leg.trainName, number: leg.trainNumber, color: leg.trainColor, textColor: leg.trainTextColor }))
            : [{ tripId: follow.tripId, fromStopId: undefined, toStopId: follow.stopId, name: follow.trainName, number: follow.trainNumber, color: follow.trainColor, textColor: follow.trainTextColor }]
        : tripId
          ? [{ tripId, fromStopId: arrivals ? undefined : stopTime?.place.stopId, toStopId: arrivals ? stopTime?.place.stopId : undefined, name: undefined, number: undefined, color: undefined, textColor: undefined }]
          : [];
    $: currentIndex = Math.min(card?.legIndex ?? 0, Math.max(0, refs.length - 1));

    function placeTrack(trip: TransitousLeg, index: number, count: number) {
        const place = index === 0 ? trip.from : index === count - 1 ? trip.to : trip.intermediateStops?.[index - 1];
        return place?.track;
    }

    // ---- what each train says, from its trip
    $: views = refs.map((ref, index) => {
        const trip = trips[ref.tripId];
        if (!trip) {
            return { ref, trip: undefined };
        }
        const stops = stopsOfLeg(trip);
        const coordinates = trip.legGeometry ? decompress(trip.legGeometry.points, trip.legGeometry.precision ?? 6).map(({ lat, lon }) => [lon, lat]) : [];
        const place = (stopId: string, fallback: number) => {
            const places = [trip.from, ...(trip.intermediateStops ?? []), trip.to];
            const found = stopId ? places.findIndex((candidate) => candidate.stopId === stopId) : -1;
            return found === -1 ? fallback : found;
        };
        const boardingIndex = place(ref.fromStopId, 0);
        const destinationIndex = place(ref.toStopId, stops.length - 1);
        const position = estimatePosition(stops, coordinates, now);
        const places = [trip.from, ...(trip.intermediateStops ?? []), trip.to];
        const status = trainStatusOf({
            stops,
            position,
            boardingIndex,
            destinationIndex,
            scheduled: { departure: Date.parse(places[boardingIndex]?.scheduledDeparture), arrival: Date.parse(places[destinationIndex]?.scheduledArrival) },
            now,
            cancelled: trip.cancelled
        });
        const tracks: Record<number, string> = {};
        [0, boardingIndex, destinationIndex, stops.length - 1].forEach((index) => {
            const track = placeTrack(trip, index, stops.length);
            if (track) {
                tracks[index] = track;
            }
        });
        // a journey shows what is ridden of a train, not the stops it ran before and after
        const first = journey ? boardingIndex : 0;
        const last = journey ? destinationIndex : stops.length - 1;
        return { ref, trip, first, last, color: ref.color ?? (trip.routeColor ? `#${trip.routeColor}` : legColors()[index % 2]), stops, coordinates, boardingIndex, destinationIndex, position, status, tracks, rows: stopRowsOf(stops, position, { boardingIndex, destinationIndex, tracks }) };
    });
    $: current = views[currentIndex];

    // ---- the map
    const legColors = () => [colorPrimary, colorTertiary];
    $: mapLegs = views.flatMap<MapLeg>((view) =>
        view.trip
            ? [
                  {
                      id: view.ref.tripId,
                      color: view.color,
                      coordinates: view.first === 0 && view.last === view.stops.length - 1 ? view.coordinates : pathBetweenStops(view.stops, view.coordinates, view.first, view.last),
                      stops: view.stops.flatMap((stop, stopIndex) => (stopIndex < view.first || stopIndex > view.last ? [] : [{ id: `${view.ref.tripId}:${stopIndex}`, name: stop.name, lat: stop.lat, lon: stop.lon }]))
                  }
              ]
            : []
    );
    $: onTheWay = current?.position && (current.position.phase === 'moving' || current.position.phase === 'atStop');
    $: mapTrain = onTheWay ? { legId: current.ref.tripId, lat: current.position.lat, lon: current.position.lon } : null;
    $: boardingStopId = current?.trip ? `${current.ref.tripId}:${current.boardingIndex}` : null;
    let selectedStop: { lat: number; lon: number } = null;
    function selectStop(view: (typeof views)[number], index: number) {
        const stop = view.stops?.[index];
        if (!stop) {
            return;
        }
        selectedStopId = `${view.ref.tripId}:${index}`;
        selectedStop = { lat: stop.lat, lon: stop.lon };
        map?.moveTo(selectedStop);
    }
    function onStopTap(stopId: string) {
        const separator = stopId.lastIndexOf(':');
        const view = views.find((candidate) => candidate.ref.tripId === stopId.slice(0, separator));
        if (view?.trip) {
            selectStop(view, Number(stopId.slice(separator + 1)));
        }
    }
    function centreOnTrain() {
        if (mapTrain) {
            map?.moveTo(mapTrain);
        } else {
            map?.fit();
        }
    }
    function showLeg(view: (typeof views)[number]) {
        map?.fit(view.ref.tripId);
    }

    // ---- the words
    const clock = (millis: number) => dayjs(millis).format('HH:mm');
    $: status = current?.trip ? current.status : undefined;
    $: headline = !status
        ? ''
        : status.kind === 'cancelled'
          ? lc('cancelled')
          : status.kind === 'arrived'
            ? lc('followed_arrived')
            : status.kind === 'waiting'
              ? status.minutesToDeparture !== undefined && status.delayMinutes < 2
                  ? lc('train_leaves_in', `${timeLeft(status.minutesToDeparture).value} ${timeLeft(status.minutesToDeparture).unit}`)
                  : status.delayMinutes >= 2
                    ? lc('train_late', status.delayMinutes)
                    : lc('followed_on_time')
              : status.kind === 'late'
                ? lc('train_late', status.delayMinutes)
                : lc('followed_on_time');
    $: detail = (() => {
        if (!current?.trip || !status) {
            return '';
        }
        const { boardingIndex, destinationIndex, stops, trip } = current;
        const boarding = stops[boardingIndex];
        const arrivalTime = clock(stops[destinationIndex].arrivalMillis);
        if (status.kind === 'waiting') {
            const planned = Date.parse(trip.intermediateStops?.[boardingIndex - 1]?.scheduledDeparture ?? (boardingIndex === 0 ? trip.from.scheduledDeparture : undefined));
            return status.delayMinutes >= 2 && planned
                ? lc('train_leaves_detail_late', boarding.name, clock(boarding.departureMillis), clock(planned), arrivalTime)
                : lc('train_leaves_detail', boarding.name, clock(boarding.departureMillis), arrivalTime);
        }
        if (status.nextStopIndex !== undefined) {
            const next = stops[status.nextStopIndex];
            return lc('train_next_stop', next.name, clock(next.arrivalMillis), arrivalTime);
        }
        return '';
    })();
    $: live = !!current?.trip?.realTime && status?.kind !== 'cancelled';
    $: waiting = status?.kind === 'waiting';
    $: tileValue = current?.trip ? (waiting ? current.tracks[current.boardingIndex] : current.tracks[current.destinationIndex]) : undefined;
    $: title = journey ? `${clock(rows[0]?.departureMillis ?? now)} → ${clock(rows[rows.length - 1]?.arrivalMillis ?? now)}` : (current?.trip?.tripTo?.name ?? current?.trip?.to.name ?? card?.title ?? '');
    $: subtitle = journey
        ? lc('train_journey_following', card?.title ?? '')
        : [current?.trip?.displayName ?? [current?.ref.name, current?.ref.number].filter(Boolean).join(' '), current?.trip?.agencyName].filter(Boolean).join(' · ');
    $: chip = current?.trip
        ? {
              name: current.trip.routeShortName || splitTrainName(current.trip.displayName).product || current.ref.name || current.trip.mode,
              color: current.ref.color ?? (current.trip.routeColor ? `#${current.trip.routeColor}` : null),
              textColor: current.ref.textColor ?? (current.trip.routeTextColor ? `#${current.trip.routeTextColor}` : null)
          }
        : current?.ref.name
          ? { name: current.ref.name, color: current.ref.color, textColor: current.ref.textColor }
          : null;

    // ---- the tickets of the trains: seats under each, and the pager one tap away
    const { legs: ticketLegs } = ticketService;
    $: tickets = follow?.kind === 'itinerary' ? legsForFollow(follow, $ticketLegs) : [];
    $: followLegs = follow?.kind === 'itinerary' ? follow.legs : [];
    const ticketOf = (tripId: string) => $ticketLegs.find((leg) => leg.tripId === tripId);
    $: seatsLine = (tripId: string) => {
        const ticket = ticketOf(tripId);
        return ticket ? seatLineOf(ticket) : '';
    };
    function openTickets(tripId?: string) {
        showTicketsPage({ followId: follow.id, openOn: ticketOf(tripId ?? refs[currentIndex]?.tripId)?.key }).catch(showError);
    }

    // ---- following
    async function toggleFollow() {
        try {
            if (isFollowed) {
                trainFollowService.unfollow(ownId);
                showSnack({ message: lc('train_unfollowed') });
                if (followId) {
                    goBack();
                }
                return;
            }
            const trip = trips[tripId];
            if (!trip || !stopTime) {
                return;
            }
            const result = await (arrivals
                ? trainFollowService.followArrival(stopTime, trip.to.name)
                : trainFollowService.followItinerary(departureItinerary(trip, stopTime.place), `${stopTime.place.name} → ${trip.to.name}`));
            showSnack({ message: lc(result === 'full' ? 'train_follow_limit' : 'train_followed') });
        } catch (error) {
            showError(error);
        }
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

    async function load(fresh = false) {
        loading = true;
        try {
            await Promise.all(
                refs.map(async (ref) => {
                    try {
                        const trip = await transitousService.getTrip(ref.tripId);
                        if (trip) {
                            trips = { ...trips, [ref.tripId]: trip };
                        }
                    } catch (error) {
                        if (fresh) {
                            showError(error);
                        }
                    }
                })
            );
        } finally {
            loading = false;
        }
    }
    onMount(() => {
        load();
        timer = setInterval(() => (now = Date.now()), TICK);
    });
    onDestroy(() => {
        clearInterval(timer);
        onLeave?.();
    });
    // the follow was stopped elsewhere (the widget): the page goes on without it
    const stopMarks = (view: (typeof views)[number], row: { boarding: boolean; destination: boolean }) => (row.boarding ? lc('train_you_board') : row.destination ? lc('train_you_get_off') : '');
</script>

<appPage backgroundColor={$colors.colorCanvas}>
    <AppBar scrollBehavior="lift">
        <stacklayout horizontalAlignment={__ANDROID__ ? 'left' : 'center'} orientation="horizontal" verticalAlignment="middle">
            {#if chip && !journey}
                <LineChip color={chip.color} fontSize={13} height={24} marginRight={8} name={chip.name} textColor={chip.textColor} />
            {/if}
            <stacklayout verticalAlignment="middle">
                <label class="ui-bar-title" lineBreak="end" maxLines={1} text={title} />
                <label class="ui-bar-subtitle" lineBreak="end" maxLines={1} text={subtitle} visibility={subtitle ? 'visible' : 'collapse'} />
            </stacklayout>
        </stacklayout>
        {#if trainFollowSupported && tickets.length}
            <AppBarItem icon="res://ph_qr_code" label={lc('tickets')} onTap={() => openTickets()} />
        {/if}
        <AppBarItem icon="res://ph_arrows_clockwise" label={lc('refresh')} onTap={() => load(true)} />
        {#if journey && isFollowed}
            <AppBarItem icon="res://phf_bell_ringing" label={lc('train_followed')} onTap={toggleFollow} />
        {/if}
    </AppBar>
    <PinnedMap bind:expanded height={MAP_HEIGHT}>
        <TrainMap
            slot="map"
            bind:this={map}
            boardingStopId={boardingStopId}
            legs={mapLegs}
            {onStopTap}
            {selectedStop}
            train={mapTrain} />
        <RoundButton slot="buttons" class="ui-pinned-button" accessibilityLabel={lc('train_recenter')} floating icon="ph-crosshair" size="bar" onTap={centreOnTrain} />
        <stacklayout slot="overlay" isPassThroughParentEnabled={true} padding="0 12 {12 + (__ANDROID__ ? $windowInset.bottom : 0)} 12" verticalAlignment="bottom" visibility={expanded && status ? 'visible' : 'collapse'}>
            <!-- rows="auto": a star row would fill the whole map, `FloatingCard`'s height being its caller's -->
            <Surface class="ui-floating-card" kind="floating" rows="auto" verticalAlignment="bottom">
                <stacklayout padding={14}>
                    <gridlayout columns="auto,*,auto" rows="auto">
                        <LineChip color={chip?.color} fontSize={13} height={24} marginRight={8} name={chip?.name ?? ''} textColor={chip?.textColor} verticalAlignment="middle" visibility={chip ? 'visible' : 'collapse'} />
                        <label class="transit-sub" col={1} lineBreak="end" maxLines={1} text={subtitle} verticalAlignment="middle" />
                        <label class="followed-status late" col={2} text={lc('followed_delay', status?.delayMinutes ?? 0)} verticalAlignment="middle" visibility={status && status.delayMinutes >= 2 && status.kind !== 'cancelled' ? 'visible' : 'collapse'} />
                    </gridlayout>
                    <gridlayout columns="*,auto" marginTop={8} rows="auto">
                        <stacklayout verticalAlignment="middle">
                            <label class="followed-title" fontSize={16} text={headline} textWrap={true} />
                            <label class="transit-sub" marginTop={2} text={detail} textWrap={true} />
                        </stacklayout>
                        <TrackTile caption={waiting ? lc('followed_track') : lc('followed_arrive')} col={1} dim={status?.kind === 'cancelled'} height={64} marginLeft={12} value={tileValue} width={64} />
                    </gridlayout>
                    {#if trainFollowSupported && !journey && (isFollowed || (stopTime && current?.trip))}
                        <Button
                            horizontalAlignment="stretch"
                            icon={isFollowed ? 'ph-bell-slash' : 'ph-bell'}
                            kind={isFollowed ? 'tonal' : 'filled'}
                            label={isFollowed ? lc('train_following_tap') : lc('train_follow')}
                            margin="10 0 0 0"
                            onTap={toggleFollow} />
                    {/if}
                </stacklayout>
            </Surface>
        </stacklayout>
        <scrollview>
            <stacklayout paddingBottom={24 + (__ANDROID__ ? $windowInset.bottom : 0)}>
                <Progress indeterminate={true} visibility={loading ? 'visible' : 'collapse'} />
                {#if status}
                    <gridlayout class="followed-card" columns="*,auto" margin="12 16 8 16">
                        <stacklayout verticalAlignment="middle">
                            <label class="followed-title" textWrap={true}>
                                <span color={colorPrimary} fontFamily={$fonts.phf} text={live ? 'phf-broadcast ' : ''} />
                                <span text={headline} />
                            </label>
                            <label class="transit-sub" marginTop={4} text={detail} textWrap={true} />
                        </stacklayout>
                        <TrackTile caption={waiting ? lc('followed_track') : lc('followed_arrive')} col={1} dim={status.kind === 'cancelled'} height={72} marginLeft={12} value={tileValue} width={72} />
                    </gridlayout>
                {/if}

                {#if tickets.length && seatsLine(refs[currentIndex]?.tripId)}
                    <gridlayout class="followed-card" columns="*,auto" margin="0 16 8 16">
                        <label class="transit-sub" text={seatsLine(refs[currentIndex]?.tripId)} textWrap={true} verticalAlignment="middle" />
                        <Button col={1} icon="ph-qr-code" kind="filled" label={lc('tickets')} onTap={() => openTickets()} />
                    </gridlayout>
                {/if}

                {#if journey && card?.change}
                    <ChangeCard change={card.change} margin="0 16 8 16" onReplan={() => replan(card.legIndex)} />
                    {#if seatsLine(followLegs[card.legIndex + 1]?.tripId)}
                        <label class="transit-sub" margin="0 20 8 20" text={lc('ticket_next_seats', card.change.next.name, card.change.next.number ?? '', seatsLine(followLegs[card.legIndex + 1]?.tripId))} textWrap={true} />
                    {/if}
                {/if}

                {#if trainFollowSupported && !journey && (isFollowed || (stopTime && current?.trip))}
                    <Button
                        horizontalAlignment="stretch"
                        icon={isFollowed ? 'ph-bell-slash' : 'ph-bell'}
                        kind={isFollowed ? 'tonal' : 'filled'}
                        label={isFollowed ? lc('train_following_tap') : lc('train_follow')}
                        margin="4 16 0 16"
                        onTap={toggleFollow} />
                    <label class="transit-sub" margin="6 16 8 16" text={isFollowed ? lc('train_following_count', $followedIds.length, MAX_FOLLOWS) : lc('train_follow_note')} textAlignment="center" textWrap={true} />
                {/if}

                {#each views as view, viewIndex (view.ref.tripId)}
                    {#if journey}
                        <gridlayout class="followed-card" columns="auto,*" margin="4 16 8 16">
                            <LineChip color={view.ref.color} fontSize={13} height={24} marginRight={8} name={view.ref.name ?? ''} textColor={view.ref.textColor} verticalAlignment="top" />
                            <stacklayout col={1}>
                                <label class="followed-title" fontSize={16} text={`${rows[viewIndex]?.from ?? ''} → ${rows[viewIndex]?.to ?? ''}`} textWrap={true} />
                                <label class="transit-sub" text={[view.ref.number, view.trip ? lc('train_stops_count', Math.max(0, view.last - view.first - 1)) : ''].filter(Boolean).join(' · ')} />
                                <label class="transit-sub" text={seatsLine(view.ref.tripId)} textWrap={true} visibility={seatsLine(view.ref.tripId) ? 'visible' : 'collapse'} />
                                <stacklayout marginTop={6} orientation="horizontal" visibility={view.trip ? 'visible' : 'collapse'}>
                                    <Button icon="ph-caret-down" kind="text" label={lc('train_stops_count', view.trip ? Math.max(0, view.last - view.first - 1) : 0)} onTap={() => (expandedLegs = { ...expandedLegs, [view.ref.tripId]: !expandedLegs[view.ref.tripId] })} size="small" />
                                    <Button icon="ph-map-pin" kind="text" label={lc('transit_show_on_map')} onTap={() => showLeg(view)} size="small" />
                                </stacklayout>
                            </stacklayout>
                        </gridlayout>
                        {#if rows[viewIndex]?.change && viewIndex !== currentIndex}
                            <ChangeCard change={rows[viewIndex].change} margin="0 16 8 16" onReplan={() => replan(viewIndex)} />
                        {/if}
                    {/if}
                    {#if view.trip && (!journey || expandedLegs[view.ref.tripId])}
                        <stacklayout>
                            {#each view.rows.rows.slice(view.first, view.last + 1) as row (row.index)}
                                <!-- the timeline is drawn by the row, as on the line page (`LineDetails.svelte`): a line from stop to stop and a dot -->
                                <canvasview
                                    class={selectedStopId === `${view.ref.tripId}:${row.index}` ? 'train-stop selected' : 'train-stop'}
                                    columns="*,auto,auto"
                                    opacity={row.state === 'passed' ? 0.5 : 1}
                                    on:tap={() => selectStop(view, row.index)}>
                                    <line horizontalAlignment="left" startX={32} startY={0} stopX={32} stopY={22} strokeColor={view.color} strokeWidth={4} visibility={row.index === view.first ? 'hidden' : 'visible'} />
                                    <line horizontalAlignment="left" startX={32} startY={22} stopX={32} stopY="100%" strokeColor={view.color} strokeWidth={4} visibility={row.index === view.last ? 'hidden' : 'visible'} />
                                    <circle
                                        antiAlias={true}
                                        fillColor={row.boarding || row.destination || row.state === 'here' ? view.color : colorSurfaceContainerLow}
                                        left={32}
                                        radius={row.boarding || row.destination ? 9 : 7}
                                        strokeColor={view.color}
                                        strokeWidth={3}
                                        top={22} />
                                    <stacklayout class="transit-stop-names" marginLeft={64}>
                                        <label
                                            class="transit-stop-name"
                                            color={row.boarding || row.destination ? colorPrimary : colorOnSurface}
                                            fontWeight={row.boarding || row.destination ? 'bold' : 'normal'}
                                            lineBreak="end"
                                            maxLines={2}
                                            text={row.name ?? ''} />
                                        <label class="transit-stop-note" text={stopMarks(view, row)} visibility={row.boarding || row.destination ? 'visible' : 'collapse'} />
                                    </stacklayout>
                                    <label class="transit-stop-note" col={1} margin="14 10 0 0" text={row.track ? `${lc('followed_track')} ${row.track}` : ''} verticalAlignment="top" visibility={row.track ? 'visible' : 'collapse'} />
                                    <stacklayout class="transit-stop-time" col={2}>
                                        <label class="transit-stop-clock" color={colorOnSurfaceVariant} horizontalAlignment="right" text={clock(row.index === view.last ? row.arrivalMillis : row.departureMillis)} />
                                    </stacklayout>
                                </canvasview>
                                {#if view.rows.movingAfter === row.index}
                                    <canvasview class="train-here" accessible={true} accessibilityLabel={lc('train_recenter')} accessibilityRole={AccessibilityRole.Button} on:tap={() => centreOnTrain()}>
                                        <line horizontalAlignment="left" startX={32} startY={0} stopX={32} stopY="100%" strokeColor={view.color} strokeWidth={4} />
                                        <circle antiAlias={true} fillColor={view.color} left={32} radius={9} strokeColor={view.color} strokeWidth={3} top="50%" />
                                        <label class="transit-stop-note" marginLeft={64} text={lc('train_here')} textWrap={true} verticalAlignment="middle" />
                                    </canvasview>
                                {/if}
                            {/each}
                        </stacklayout>
                    {/if}
                {/each}
                <label class="transit-sub" color={colorOnSurfaceVariant} margin="12 16 0 16" text={lc('followed_position_estimated')} textAlignment="center" textWrap={true} />
            </stacklayout>
        </scrollview>
    </PinnedMap>
</appPage>
