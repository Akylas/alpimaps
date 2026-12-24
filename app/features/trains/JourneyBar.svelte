<script lang="ts">
    // The bar of a journey in the results: one block per leg, as long as the leg lasts. Walking is dashed with a person, a line is
    // in the colour of its feed with its mode and name, none: a tint. E-ink outlines them all (no colour there).
    import { Color } from '@nativescript/core';
    import { isEInk } from '~/helpers/theme';
    import { type TransitousItinerary, type TransitousLeg, modeGlyph } from '~/features/trains/TransitousService';
    import { isWalkLeg, legBlockWidths, legName } from '~/features/trains/journey';
    import { fonts, screenWidthDips } from '~/variables';

    export let itinerary: TransitousItinerary;

    const BLOCK_HEIGHT = 26;
    const BLOCK_GAP = 3;
    // under this width the block shows its glyph only
    const NAME_MIN_WIDTH = 58;
    // the platforms have no dashed border: the walking blocks are drawn
    const DASH = '4 3 0';
    const WALK_STROKE = '#808080';

    // the rows are 16 from the edge; measured once laid out
    let width = screenWidthDips - 32;
    $: widths = legBlockWidths(
        itinerary.legs.map((leg) => leg.duration),
        width,
        BLOCK_GAP,
        BLOCK_HEIGHT
    );

    function feedColor(leg: TransitousLeg) {
        return !isEInk && leg.routeColor ? `#${leg.routeColor}` : null;
    }
    function foreground(leg: TransitousLeg) {
        const color = feedColor(leg);
        if (!color) {
            return null;
        }
        return leg.routeTextColor ? `#${leg.routeTextColor}` : new Color(color).getBrightness() >= 170 ? '#000000' : '#ffffff';
    }
    function onLayout(event) {
        const measured = event.object.getActualSize().width;
        if (measured > 0 && Math.round(measured) !== Math.round(width)) {
            width = measured;
        }
    }
</script>

<stacklayout class="journey-bar" orientation="horizontal" {...$$restProps} on:layoutChanged={onLayout}>
    {#each itinerary.legs as leg, index}
        {#if isWalkLeg(leg)}
            <gridlayout class="journey-block walk" height={BLOCK_HEIGHT} marginRight={index < itinerary.legs.length - 1 ? BLOCK_GAP : 0} width={widths[index]}>
                <canvasview>
                    <rectangle borderRadius={BLOCK_HEIGHT / 2} dash={DASH} height={BLOCK_HEIGHT - 2} left={1} strokeColor={isEInk ? 'black' : WALK_STROKE} strokeWidth={1.5} top={1} width={widths[index] - 2} />
                </canvasview>
                <label class="journey-block-glyph" fontFamily={$fonts.ph} horizontalAlignment="center" text="ph-person-simple-walk" verticalAlignment="middle" />
            </gridlayout>
        {:else}
            <gridlayout class="journey-block line" backgroundColor={feedColor(leg)} height={BLOCK_HEIGHT} marginRight={index < itinerary.legs.length - 1 ? BLOCK_GAP : 0} width={widths[index]}>
                <stacklayout horizontalAlignment="center" orientation="horizontal" verticalAlignment="middle">
                    <label class="journey-block-glyph" color={foreground(leg)} fontFamily={modeGlyph(leg.mode).fontFamily ?? $fonts.mdi} text={modeGlyph(leg.mode).text} verticalAlignment="middle" />
                    <label
                        class="journey-block-name"
                        color={foreground(leg)}
                        lineBreak="end"
                        maxLines={1}
                        text={legName(leg)}
                        verticalAlignment="middle"
                        visibility={widths[index] >= NAME_MIN_WIDTH ? 'visible' : 'collapse'} />
                </stacklayout>
            </gridlayout>
        {/if}
    {/each}
</stacklayout>
