<script lang="ts">
    // The shared icon button, which Android draws on a canvas: here it is the Material `mdbutton` there (ripple, accessibility, a tap through
    // the gesture handler like the other buttons), with the same props as the shared one has. iOS keeps the shared one, an `mdbutton` too.
    import { Color } from '@nativescript/core';
    import SharedIconButton from '@shared/components/IconButton.svelte';
    import { showToolTip } from '@shared/utils/ui';
    import { isEInk } from '~/helpers/theme';
    import { actionBarButtonHeight, colors, fontScaleMaxed, fonts } from '~/variables';

    let { colorAccentContainer, colorOnSurface, colorOnSurfaceVariant2, colorPrimary } = $colors;
    $: ({ colorAccentContainer, colorOnSurface, colorOnSurfaceVariant2, colorPrimary } = $colors);
    export let white = false;
    export let toggable = false;
    export let gray = toggable;
    export let isSelected = false;
    export let borderRadius = 4;
    export let selectedColor = white ? 'white' : undefined;
    export let color: string | Color = toggable ? (isEInk ? '#C4C7C8' : null) : null;
    export let maxFontScale = null;

    $: sizeScale = maxFontScale ?? Math.min($fontScaleMaxed, 1.4);
    // the sky toggles' on state; e-ink already greys the off state
    $: selectedBackgroundColor = toggable && isSelected && !isEInk ? colorAccentContainer : undefined;

    // Android: what the shared button reads of the rest
    $: ({ text = null, fontFamily = $fonts.mdi, isEnabled = true, small = false, size = null, tooltip = null, rounded = true, shape = null, height = null, width = null, fontSize = 0, isVisible = true, isHidden = false, onLongPress = null, ...androidRest } = $$restProps);
    $: androidSize = size ?? (small ? 30 : $actionBarButtonHeight);
    $: androidColor = !isEnabled ? colorOnSurfaceVariant2 : (color ?? (white ? 'white' : gray ? colorOnSurfaceVariant2 : colorOnSurface));
    $: inkColor = isSelected ? (selectedColor || colorPrimary) : androidColor;
    $: radius = shape === 'round' || (rounded && !shape) ? (height || androidSize) / 2 : borderRadius;
    $: longPress = onLongPress || tooltip ? (event) => (onLongPress ? onLongPress(event) : showToolTip(tooltip)) : null;
    $: backgroundProps = selectedBackgroundColor ? { backgroundColor: selectedBackgroundColor } : {};
</script>

{#if __ANDROID__ && !androidRest.subtitle}
    <mdbutton
        class="ui-textbtn"
        accessibilityLabel={tooltip}
        borderRadius={radius}
        color={inkColor}
        {fontFamily}
        fontSize={fontSize || (small ? 16 : 24)}
        height={height || androidSize}
        isUserInteractionEnabled={isEnabled}
        padding={0}
        rippleColor={androidColor}
        {text}
        variant="text"
        visibility={isVisible ? 'visible' : isHidden ? 'hidden' : 'collapse'}
        width={width || androidSize}
        {...backgroundProps}
        {...androidRest}
        on:tap
        on:loaded
        on:longPress={longPress} />
{:else}
<SharedIconButton
    {borderRadius}
    {color}
    disabledColor={isEInk ? '#ccc' : 'lightgray'}
    {gray}
    grayColor={colorOnSurfaceVariant2}
    {isSelected}
    {selectedBackgroundColor}
    selectedColor={selectedColor || colorPrimary}
    {sizeScale}
    {white}
    {...$$restProps}
    on:tap
    on:loaded />
{/if}
