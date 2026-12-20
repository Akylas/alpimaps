<script lang="ts">
    // The Following page of the transit sheet: one card per followed train or trip (at most 3), a dashed row while there is room for one more.
    // The widget and the notifications show the same cards.
    import { showError } from '@shared/utils/showError';
    import dayjs from 'dayjs';
    import { onDestroy, onMount } from 'svelte';
    import PageHeader from '~/components/ui/PageHeader.svelte';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import FollowedCardView from '~/features/trains/FollowedCardView.svelte';
    import TransitousAttribution from '~/features/trains/TransitousAttribution.svelte';
    import { trainFollowService } from '~/features/trains/TrainFollowService';
    import { buildFollowedCards } from '~/features/trains/followed';
    import { replanFromChange } from '~/features/trains/followedActions';
    import { MAX_FOLLOWS } from '~/features/trains/trainFollow';
    import { lc } from '~/helpers/locale';
    import { showSnack } from '~/utils/ui';
    import { colors } from '~/variables';
    import type { PageSpec } from '~/components/ui/PageStack.svelte';

    export let onBack: () => void = null;
    export let onPush: (page: PageSpec) => void;
    /** a train to open at once: the widget and the notifications lead to one */
    export let open: string = null;

    const REFRESH_TICK = 20 * 1000;
    const { followed } = trainFollowService;

    $: ({ colorOnSurfaceVariant } = $colors);
    let now = Date.now();
    let refreshing = false;
    const timer = setInterval(() => (now = Date.now()), REFRESH_TICK);
    onDestroy(() => clearInterval(timer));
    onMount(() => open && onPush({ id: 'followedTrain', followId: open }));

    $: cards = buildFollowedCards($followed.follows, $followed.models, now);
    $: lastFetch = Math.max(0, ...Object.values($followed.models).map((model) => model.fetchedAtMillis ?? 0));
    $: subtitle = lc('followed_subtitle', $followed.follows.length, MAX_FOLLOWS, lastFetch ? dayjs(lastFetch).format('HH:mm') : '–');

    async function refresh() {
        refreshing = true;
        try {
            await trainFollowService.refreshAll(true);
            now = Date.now();
        } catch (error) {
            showError(error);
        } finally {
            refreshing = false;
        }
    }
    function stop(id: string) {
        trainFollowService.unfollow(id);
        showSnack({ message: lc('train_unfollowed') });
    }
    async function replan(id: string, legIndex: number) {
        try {
            const follow = $followed.follows.find((candidate) => candidate.id === id);
            if (follow?.kind === 'itinerary') {
                await replanFromChange(follow, legIndex);
            }
        } catch (error) {
            showError(error);
        }
    }
</script>

<gridlayout rows="auto,*,auto">
    <PageHeader icon="phf-bell-ringing" {onBack} {subtitle} title={lc('followed_trains')}>
        <RoundButton col={2} disabled={refreshing} icon="ph-arrows-clockwise" onTap={refresh} size="bar" />
    </PageHeader>
    <scrollview id="scrollView" row={1}>
        <stacklayout>
            {#each cards as card (card.id)}
                <FollowedCardView
                    {card}
                    {now}
                    onDetails={() => onPush({ id: 'followedTrain', followId: card.id })}
                    onReplan={card.legIndex === undefined ? null : () => replan(card.id, card.legIndex)}
                    onStop={() => stop(card.id)} />
            {/each}
            {#if !$followed.follows.length}
                <label class="transit-empty" text={lc('followed_empty')} />
                <label class="transit-sub" marginLeft={32} marginRight={32} text={lc('followed_empty_hint')} textAlignment="center" textWrap={true} />
            {:else if $followed.follows.length < MAX_FOLLOWS}
                <label
                    borderColor={colorOnSurfaceVariant}
                    borderRadius={20}
                    borderWidth={1.5}
                    color={colorOnSurfaceVariant}
                    margin="0 16 12 16"
                    padding={14}
                    text={lc('followed_free_slot')}
                    textAlignment="center" />
            {/if}
        </stacklayout>
    </scrollview>
    <TransitousAttribution live={true} row={2} />
</gridlayout>
