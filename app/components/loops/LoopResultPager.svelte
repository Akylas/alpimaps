<script lang="ts">
    // The loops the panel found, as one pager of floating cards over the map (the results pager's UX): a pill says which loop this is, and a card
    // gives what the loop is: its rank and how well it is what was asked (the ring of the badge), its length, time and climb, its elevation profile
    // (the chart of the app), the lens that colours it, and how much of it goes over the same ways. The loop on the page is the one the map shows.
    import { Template } from '@nativescript-community/svelte-native/components';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import type { Pager } from '@nativescript-community/ui-pager';
    import { ObservableArray, type View } from '@nativescript/core';
    import ElevationChart from '~/components/chart/ElevationChart.svelte';
    import { ACTIVITIES, PROFILE_CHOICES } from '~/components/directions/profileOptions';
    import FloatingCard from '~/components/ui/FloatingCard.svelte';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import Surface from '~/components/ui/Surface.svelte';
    import TextButton from '~/components/ui/TextButton.svelte';
    import { RESULT_PAGER_GAP, RESULT_PAGER_PEEK, RESULT_PAGER_PILL, RESULT_PAGER_SPACING, resultPagerBottom } from '~/components/ui/metrics';
    import { LOOP_LENSES, type LensProfileStyle, type LoopLens, lensProfileStyle } from '~/features/loops/loopLens';
    import { type Loop, LOOP_WARNING_ELEVATION, LOOP_WARNING_LENGTH, LOOP_WARNING_OVERLAP } from '~/features/loops/loopRequest';
    import { loopScore, scoreColor } from '~/features/loops/loopScore';
    import { type LoopAnalysis, type LoopResults, loopLens, loopResults } from '~/features/loops/loopStore';
    import { convertElevation, formatDistance, formatDuration } from '~/helpers/formatter';
    import { lc } from '~/helpers/locale';
    import { isEInk } from '~/helpers/theme';
    import type { IItem } from '~/models/Item';
    import { surfaceColors } from '~/utils/routing';
    import { showSnack } from '~/utils/ui';
    import { fonts } from '~/variables';
    import LoopRankBadge from './LoopRankBadge.svelte';
    import { LOOP_CARD_HEIGHT } from './loopMetrics';

    const WARNING_KEYS = { [LOOP_WARNING_LENGTH]: 'loop_warning_403', [LOOP_WARNING_OVERLAP]: 'loop_warning_405', [LOOP_WARNING_ELEVATION]: 'loop_warning_406' };

    export let onFocus: (index: number) => void = null;
    export let onClose: () => void = null;
    export let onAdd: (loop: Loop) => void = null;
    export let onShare: (loop: Loop, anchor: View) => void = null;

    $: results = $loopResults;

    /** What a card shows, all of it: the template of a page does not follow the variables around it, only its item. */
    interface LoopCard {
        loop: Loop;
        analysis: LoopAnalysis | undefined;
        score: number;
        icon: string;
        warning: string | undefined;
        lens: LoopLens;
        /** the loop as the item the profile chart reads its profile from, once the loop is read from the map */
        profileItem: IItem | undefined;
        /** how the lens colours the chart: the marks under it and its fill */
        style: LensProfileStyle;
    }
    let items = new ObservableArray<LoopCard>([]);
    let shownLoops: Loop[] = null;
    let shownAnalysis: LoopResults['analysis'] = {};
    let shownLens: LoopLens = 'none';

    function profileItemOf(loop: Loop, analysis: LoopAnalysis | undefined): IItem | undefined {
        return analysis?.profile
            ? {
                  type: 'Feature',
                  properties: {},
                  profile: analysis.profile,
                  route: { totalDistance: loop.lengthKm * 1000, totalTime: loop.timeSeconds },
                  geometry: { type: 'LineString', coordinates: loop.positions.map(({ lat, lon }) => [lon, lat]) }
              }
            : undefined;
    }
    function cardOf(loop: Loop, state: LoopResults): LoopCard {
        const analysis = state.analysis[loop.rank];
        return {
            loop,
            analysis,
            score: loopScore(loop, { gainTarget: state.gainTarget }),
            icon: ACTIVITIES[state.profile]?.find((choice) => choice.value === state.activity)?.icon ?? PROFILE_CHOICES.find((choice) => choice.value === state.profile)?.icon ?? '',
            // the warnings are about the best loop: the others are what was left
            warning: loop.rank === 1 ? state.warnings.map((code) => WARNING_KEYS[code]).find((key) => key) : undefined,
            lens: $loopLens,
            profileItem: profileItemOf(loop, analysis),
            style: lensProfileStyle($loopLens, analysis ?? {}, surfaceColors)
        };
    }
    // new loops are new cards; a loop that was read from the map, or a lens that was turned, is the same card with its profile and surfaces
    $: if (results?.loops !== shownLoops) {
        shownLoops = results?.loops ?? null;
        shownAnalysis = {};
        shownLens = $loopLens;
        items = new ObservableArray(results ? results.loops.map((loop) => cardOf(loop, results)) : []);
    } else if (results && (results.analysis !== shownAnalysis || $loopLens !== shownLens)) {
        const lensChanged = $loopLens !== shownLens;
        results.loops.forEach((loop, index) => {
            if (lensChanged || results.analysis[loop.rank] !== shownAnalysis[loop.rank]) {
                items.setItem(index, cardOf(loop, results));
            }
        });
        shownAnalysis = results.analysis;
        shownLens = $loopLens;
    }
    $: selectedIndex = results?.focused ?? 0;
    // the page is as wide as the pager less the neighbours' share; Android keeps the spacing out of the peek, iOS inside
    const peaking = __ANDROID__ ? RESULT_PAGER_PEEK + RESULT_PAGER_SPACING : RESULT_PAGER_PEEK;
    let pager: NativeViewElementNode<Pager>;

    // how the loop on the map is coloured: its line only, its grade, the surface it is on, or its climbs
    const LENS_ICONS: { [lens in LoopLens]: string } = { none: 'ph-minus', grade: 'ph-chart-line-up', surface: 'ph-path', climbs: 'ph-mountains' };

    function onPageChange(event: { object: Pager }) {
        const index = event.object.selectedIndex;
        if (results && index !== results.focused) {
            onFocus?.(index);
        }
    }
    const unpavedShare = (card: LoopCard) => card.analysis?.stats?.surfaces?.find((entry) => entry.id === 'unpaved')?.perc;
</script>

<gridlayout id="loopPager" clipToBounds={false} marginBottom={resultPagerBottom()} rows="auto,auto" visibility={results ? 'visible' : 'collapse'} {...$$restProps}>
    <gridlayout clipToBounds={false} columns="auto,*,auto" height={RESULT_PAGER_PILL} margin={`0 16 ${RESULT_PAGER_GAP} 16`}>
        <Surface class="ui-status-pill" horizontalAlignment="left" kind="floating" shape="capsule">
            {#if __ANDROID__}
                <TextButton class="ui-status-pill-text" text={lc('loop_position', selectedIndex + 1, results?.loops.length ?? 0)} />
            {:else}
                <label class="ui-status-pill-text" text={lc('loop_position', selectedIndex + 1, results?.loops.length ?? 0)} />
            {/if}
        </Surface>
        <RoundButton accessibilityLabel={lc('close')} col={2} floating={true} icon="ph-x" onTap={() => onClose?.()} size="compact" />
    </gridlayout>
    <pager
        bind:this={pager}
        disableAnimation={isEInk}
        height={LOOP_CARD_HEIGHT}
        {items}
        {peaking}
        preserveIndexOnItemsChange={true}
        row={1}
        {selectedIndex}
        spacing={RESULT_PAGER_SPACING}
        on:selectedIndexChange={onPageChange}
    >
        <Template let:item>
            <FloatingCard height={LOOP_CARD_HEIGHT}>
                <gridlayout clipToBounds={false} rows="auto,*,auto,auto">
                    <!-- the rank with the ring of its score; the length with what it is walked or ridden with; Save and Share -->
                    <gridlayout columns="auto,*,auto">
                        <LoopRankBadge color={scoreColor(item.score)} rank={item.loop.rank} score={item.score} verticalAlignment="middle" />
                        <stacklayout class="result-heading" col={1} marginLeft={10} verticalAlignment="middle">
                            <gridlayout columns="auto,auto" horizontalAlignment="left">
                                <label fontFamily={$fonts.ph} fontSize={20} marginRight={4} text={item.icon} verticalAlignment="middle" />
                                <label class="result-title" col={1} text={formatDistance(item.loop.lengthKm * 1000)} />
                            </gridlayout>
                            <label class="result-subtitle" lineBreak="end" maxLines={1} text={item.warning ? lc(item.warning) : formatDuration(item.loop.timeSeconds)} />
                        </stacklayout>
                        <stacklayout col={2} horizontalAlignment="right" orientation="horizontal" verticalAlignment="middle">
                            <RoundButton accessibilityLabel={lc('save')} icon="ph-bookmark-simple" prominent={true} size="compact" onTap={() => onAdd?.(item.loop)} />
                            <RoundButton accessibilityLabel={lc('share')} icon="ph-share-network" marginLeft={6} size="compact" tonal={true} onTap={(event) => onShare?.(item.loop, event.object)} />
                        </stacklayout>
                    </gridlayout>
                    <!-- the profile of the app, small: its marks under it say what the lens says, its fill follows -->
                    <gridlayout margin="4 0 4 0" row={1}>
                        {#if item.profileItem}
                            <ElevationChart
                                fill={item.style.fill}
                                item={item.profileItem}
                                markHeight={8}
                                marks={item.style.marks}
                                mini={true}
                                showAscents={false}
                                showProfileGrades={item.style.grades}
                                showWaypoints={false}
                            />
                        {/if}
                    </gridlayout>
                    <!-- how the loop is coloured, on the map and on its profile: icons only, the card is small. A hold says the name -->
                    <stacklayout orientation="horizontal" row={2}>
                        {#each LOOP_LENSES as lens (lens)}
                            <RoundButton
                                accessibilityLabel={lc(`loop_lens_${lens}`)}
                                icon={LENS_ICONS[lens]}
                                marginRight={6}
                                selected={item.lens === lens}
                                size="compact"
                                tonal={true}
                                onLongPress={() => showSnack({ message: lc(`loop_lens_${lens}`) })}
                                onTap={() => loopLens.set(lens)}
                            />
                        {/each}
                    </stacklayout>
                    <stacklayout margin="4 0 0 0" orientation="horizontal" row={3}>
                        <label class="result-detail-icon" fontFamily={$fonts.ph} text="ph-arrow-up-right" />
                        <label class="result-detail-text" text={convertElevation(item.analysis?.profile?.dplus ?? item.loop.gain)} />
                        <label class="result-detail-icon" fontFamily={$fonts.ph} text="ph-arrow-down-right" />
                        <label class="result-detail-text" text={convertElevation(Math.abs(item.analysis?.profile?.dmin ?? item.loop.loss))} />
                        <label class="result-detail-icon" fontFamily={$fonts.ph} text="ph-repeat" />
                        <label class="result-detail-text" text={lc('loop_overlap', `${Math.round(item.loop.overlap * 100)}%`)} />
                        <label class="result-detail-icon" fontFamily={$fonts.ph} text="ph-path" visibility={unpavedShare(item) ? 'visible' : 'collapse'} />
                        <label class="result-detail-text" text={lc('loop_unpaved', `${Math.round((unpavedShare(item) ?? 0) * 100)}%`)} visibility={unpavedShare(item) ? 'visible' : 'collapse'} />
                    </stacklayout>
                </gridlayout>
            </FloatingCard>
        </Template>
    </pager>
</gridlayout>
