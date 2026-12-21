<script lang="ts">
    // An icon button: 44 on the map (`map`: 48 on Android), 40 in a bar, 32 compact. On iOS 26+ it is a system glass button (it reacts to
    // touch as the system's do); on Android the Material `mdbutton` (ripple) with its fill, insets and minimum size undone, so `.ui-iconbtn`
    // draws it; iOS before 26 keeps a label. `floating` puts it on its own `Surface` (not on iOS 26). The icon is the text, in the icon font.
    // Android needs gesturehandler with the fix of nativescript-community/gesturehandler#26 (a button that scrolls its own text lost its tap).
    import { AccessibilityRole } from '@nativescript/core';
    import { isGlass } from '~/helpers/theme';
    import { fonts } from '~/variables';
    import Surface from './Surface.svelte';
    import { classes } from './classes';

    export let icon: string;
    export let iconFontFamily: string = null;
    export let size: 'normal' | 'bar' | 'compact' | 'large' | 'map' = 'normal';
    export let floating = false;
    /** on: a fill and a bold glyph */
    export let selected = false;
    /** a quiet action beside a filled one: the tonal fill, not floating */
    export let tonal = false;
    /** the one main action of the surface: tinted */
    export let prominent = false;
    /** the glyph alone, no glass, no fill: a button of a row (iOS draws it as a plain system button) */
    export let plain = false;
    export let disabled = false;
    /** the glyph's colour when it says something (a red record dot); the css gives the default */
    export let color: string = null;
    /** degrees: the compass needle turns with the map */
    export let rotation = 0;
    /** what a screen reader says: the glyph alone says nothing, so every caller gives one */
    export let accessibilityLabel: string = null;
    export let onTap: (event) => void = null;
    export let onLongPress: (event) => void = null;
    let className: string = null;
    export { className as class };

    $: colorProps = color ? { color } : {};
    $: buttonClass = classes('ui-iconbtn', size !== 'normal' && size, selected && 'selected', tonal && 'tonal', prominent && 'prominent', disabled && 'disabled', floating && 'round');
    $: a11yProps = accessibilityLabel ? { accessibilityLabel, accessibilityRole: AccessibilityRole.Button } : {};
</script>

{#if __IOS__ && isGlass}
    <mdbutton
        class={classes(buttonClass, className)}
        fontFamily={iconFontFamily ?? $fonts.ph}
        isEnabled={!disabled}
        padding={0}
        {...colorProps}
        {...a11yProps}
        rotate={rotation}
        text={icon}
        variant={prominent ? 'prominentGlass' : plain ? 'plain' : 'glass'}
        {...$$restProps}
        on:tap={(event) => onTap?.(event)}
        on:longPress={(event) => onLongPress?.(event)} />
{:else if floating}
    <Surface class={className} horizontalAlignment="center" kind="floating" shape="round" verticalAlignment="middle" {...$$restProps}>
        {#if __ANDROID__}
            <mdbutton
                class={buttonClass}
                fontFamily={iconFontFamily ?? $fonts.ph}
                isUserInteractionEnabled={!disabled}
                padding={0}
                rotate={rotation}
                text={icon}
                variant="text"
                {...colorProps}
                {...a11yProps}
                on:tap={(event) => onTap?.(event)}
                on:longPress={(event) => onLongPress?.(event)} />
        {:else}
            <label
                class={buttonClass}
                fontFamily={iconFontFamily ?? $fonts.ph}
                isUserInteractionEnabled={!disabled}
                rotate={rotation}
                text={icon}
                {...colorProps}
                {...a11yProps}
                on:tap={(event) => onTap?.(event)}
                on:longPress={(event) => onLongPress?.(event)} />
        {/if}
    </Surface>
{:else if __ANDROID__}
    <mdbutton
        class={classes(buttonClass, className)}
        fontFamily={iconFontFamily ?? $fonts.ph}
        isUserInteractionEnabled={!disabled}
        padding={0}
        rotate={rotation}
        text={icon}
        variant="text"
        {...colorProps}
        {...a11yProps}
        {...$$restProps}
        on:tap={(event) => onTap?.(event)}
        on:longPress={(event) => onLongPress?.(event)} />
{:else}
    <label
        class={classes(buttonClass, className)}
        fontFamily={iconFontFamily ?? $fonts.ph}
        isUserInteractionEnabled={!disabled}
        rotate={rotation}
        text={icon}
        {...colorProps}
        {...a11yProps}
        {...$$restProps}
        on:tap={(event) => onTap?.(event)}
        on:longPress={(event) => onLongPress?.(event)} />
{/if}
