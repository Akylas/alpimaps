<script lang="ts">
    // a line as the journey results draw it: the mode's icon and the line's name on the line's own colour. E-ink: black on white, outlined
    import { Color } from '@nativescript/core';
    import { isEInk } from '~/helpers/theme';
    import { modeGlyph } from '~/features/trains/TransitousService';
    import { colors, fonts } from '~/variables';

    export let name: string;
    export let mode: string = null;
    /** `#rrggbb`, null when the feed has none: a tint of the app's colour then */
    export let color: string = null;
    export let textColor: string = null;
    /** no background, eg walking */
    export let plain = false;
    export let height = 24;
    export let fontSize = 13;

    let { colorOnSurface, colorOnSurfaceVariant, colorPrimary } = $colors;
    $: ({ colorOnSurface, colorOnSurfaceVariant, colorPrimary } = $colors);
    // `isEInk` is a plain variable that changes with the theme: read it again when the colors do
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const readEInk = (_colors: unknown) => isEInk;
    $: eink = readEInk($colors);

    $: glyph = mode ? modeGlyph(mode) : null;
    $: background = plain ? null : eink ? '#ffffff' : (color ?? new Color(colorPrimary).setAlpha(36).hex);
    $: foreground = eink ? '#000000' : plain ? colorOnSurfaceVariant : color ? (textColor ?? (new Color(color).getBrightness() >= 170 ? '#000000' : '#ffffff')) : colorOnSurface;
</script>

<stacklayout
    backgroundColor={background}
    borderColor={eink && !plain ? '#000000' : null}
    borderRadius={eink ? 6 : 4}
    borderWidth={eink && !plain ? 1.5 : 0}
    {height}
    horizontalAlignment="left"
    orientation="horizontal"
    padding="0 6"
    verticalAlignment="middle"
    {...$$restProps}>
    {#if glyph}
        <label color={foreground} fontFamily={glyph.fontFamily ?? $fonts.mdi} fontSize={fontSize + 1} text={glyph.text} verticalAlignment="middle" />
    {/if}
    <label color={foreground} {fontSize} fontWeight="bold" lineBreak="end" maxLines={1} paddingLeft={mode ? 3 : 0} text={name} verticalAlignment="middle" />
</stacklayout>
