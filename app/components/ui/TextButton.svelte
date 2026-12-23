<script lang="ts">
    // A word or a glyph that is tapped and is drawn by its own class (a value chip, a reset glyph), not by `Button`'s or `RoundButton`'s:
    // still the platform's button. iOS 26 the system's `plain` one (it reacts to the touch), Android the Material one (`filled`: it takes
    // the css background; else no fill), before 26 a label. Looks are all in the class, with `.ui-textbtn` undoing the Material minimums.
    import { AccessibilityRole } from '@nativescript/core';
    import { isGlass } from '~/helpers/theme';
    import { classes } from './classes';

    export let text: string;
    export let fontFamily: string = null;
    /** Android: the css background is the button's fill (a chip); else it has none (a glyph) */
    export let filled = false;
    export let disabled = false;
    /** what a screen reader says: a glyph alone says nothing */
    export let accessibilityLabel: string = null;
    export let onTap: (event) => void = null;
    export let onLongPress: (event) => void = null;
    let className: string = null;
    export { className as class };

    $: a11yProps = accessibilityLabel ? { accessibilityLabel, accessibilityRole: AccessibilityRole.Button } : {};
    $: fontProps = fontFamily ? { fontFamily } : {};
</script>

{#if __IOS__ && isGlass}
    <mdbutton class={classes('ui-textbtn', className)} isEnabled={!disabled} {text} variant="plain" {...fontProps} {...a11yProps} {...$$restProps} on:tap={(event) => onTap?.(event)} on:longPress={(event) => onLongPress?.(event)} />
{:else if __ANDROID__}
    <mdbutton
        class={classes('ui-textbtn', className)}
        isUserInteractionEnabled={!disabled}
        {text}
        variant={filled ? 'flat' : 'text'}
        {...fontProps}
        {...a11yProps}
        {...$$restProps}
        on:tap={(event) => onTap?.(event)}
        on:longPress={(event) => onLongPress?.(event)} />
{:else}
    <label class={className} isUserInteractionEnabled={!disabled} {text} {...fontProps} {...a11yProps} {...$$restProps} on:tap={(event) => onTap?.(event)} on:longPress={(event) => onLongPress?.(event)} />
{/if}
