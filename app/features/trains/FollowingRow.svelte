<script lang="ts">
    // Opens the Following page from where trains are looked at: the transit popover and the footers of the stop and station sheets.
    // It says how many trains are followed and which one leaves next with its track. Nothing is drawn while nothing is followed.
    import dayjs from 'dayjs';
    import { trainFollowService } from '~/features/trains/TrainFollowService';
    import { buildFollowedCards } from '~/features/trains/followed';
    import { MAX_FOLLOWS } from '~/features/trains/trainFollow';
    import { lc } from '~/helpers/locale';
    import { colors, fonts } from '~/variables';

    export let onTap: () => void;

    const { followed } = trainFollowService;

    $: ({ colorOnPrimaryContainer } = $colors);
    $: cards = buildFollowedCards($followed.follows, $followed.models, Date.now());
    $: next = [...cards].sort((first, second) => first.timeMillis - second.timeMillis)[0];
    $: nextText = next
        ? [next.track ? lc('followed_row_next', next.track, dayjs(next.timeMillis).format('HH:mm')) : lc('followed_row_next_no_track', dayjs(next.timeMillis).format('HH:mm')), next.delayMinutes >= 2 ? lc('followed_delay', next.delayMinutes) : '']
              .filter(Boolean)
              .join(' ')
        : '';
</script>

{#if $followed.follows.length}
    <gridlayout class="followed-row" columns="auto,*,auto" on:tap={onTap} {...$$restProps}>
        <label color={colorOnPrimaryContainer} fontFamily={$fonts.phf} fontSize={22} text="phf-bell-ringing" verticalAlignment="middle" />
        <stacklayout col={1} marginLeft={10} verticalAlignment="middle">
            <label class="followed-row-title" lineBreak="end" maxLines={1} text={lc('followed_row', $followed.follows.length, MAX_FOLLOWS)} />
            <label class="followed-row-sub" lineBreak="end" maxLines={1} text={nextText} visibility={nextText ? 'visible' : 'collapse'} />
        </stacklayout>
        <label color={colorOnPrimaryContainer} col={2} fontFamily={$fonts.ph} fontSize={20} text="ph-caret-right" verticalAlignment="middle" />
    </gridlayout>
{/if}
