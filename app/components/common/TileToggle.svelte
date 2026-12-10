<script lang="ts">
    // a compact on/off tile: icon and one line label, one view. A label rather than an mdbutton, as Pill: inside a
    // sheet, the sheet's pan gesture swallows a native button's touches. The margin keeps the ink inside the outline.
    // Without an option the tile collapses: a list template keeps the same views from one item to the next
    import type { Writable } from 'svelte/store';
    import { isEInk } from '~/helpers/theme';
    import { colors, fonts } from '~/variables';

    export let option: { icon?: string; title: string; store: Writable<boolean>; onLongPress?: (event) => unknown } = null;

    let { colorCard, colorOnPrimaryContainer, colorOnSurface, colorOutlineVariant, colorPrimary, colorPrimaryContainer } = $colors;
    $: ({ colorCard, colorOnPrimaryContainer, colorOnSurface, colorOutlineVariant, colorPrimary, colorPrimaryContainer } = $colors);

    let store: Writable<boolean> = null;
    // eslint-disable-next-line svelte/require-store-reactive-access
    $: store = option?.store ?? null;
    // on: fill, a thicker outline and a bold label, never the hue alone. E-ink: filled black, white text
    $: selected = !!$store;
</script>

<label
    backgroundColor={selected ? (isEInk ? 'black' : colorPrimaryContainer) : colorCard}
    borderColor={selected ? (isEInk ? 'black' : colorPrimary) : isEInk ? colorOnSurface : colorOutlineVariant}
    borderRadius={12}
    borderWidth={selected ? 1.5 : 1}
    color={selected ? (isEInk ? 'white' : colorOnPrimaryContainer) : colorOnSurface}
    height={40}
    lineBreak="end"
    margin="4"
    maxLines={1}
    padding="0 6"
    rippleColor={colorPrimary}
    textAlignment="center"
    verticalTextAlignment="center"
    visibility={option ? 'visible' : 'collapse'}
    {...$$restProps}
    on:tap={() => store?.set(!selected)}
    on:longPress={(event) => option?.onLongPress?.(event)}>
    <!-- always the same spans: a formatted string whose children come and go breaks the update -->
    <span fontFamily={$fonts.mdi} fontSize={16} text={option?.icon ?? ''} />
    <span fontSize={12} fontWeight={selected ? 'bold' : 'normal'} text={' ' + (option?.title ?? '')} />
</label>
