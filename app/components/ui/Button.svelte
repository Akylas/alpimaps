<script lang="ts">
    // The button of the design. Android: the Material `mdbutton` (ripple, the shape morph) with its Material fill, insets, minimum width and
    // elevation undone, so `.ui-btn` alone draws it. Elsewhere a label. Looks, per platform, are all in `.ui-btn`.
    // Android needs gesturehandler with the fix of nativescript-community/gesturehandler#26: an mdbutton with `white-space: nowrap`
    // scrolls its own text, and before the fix the handler's hit test rejected every touch on it (the tap was lost).
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import type { View } from '@nativescript/core';
    import { afterUpdate } from 'svelte';
    import { fonts } from '~/variables';
    import { type ButtonKind, classes } from './classes';

    export let kind: ButtonKind = 'filled';
    export let size: 'normal' | 'small' = 'normal';
    export let label: string = null;
    export let icon: string = null;
    export let iconFontFamily: string = null;
    /** a toggle that is on: Android morphs it to a rounded square, e-ink fills it */
    export let selected = false;
    /** a toggle that is on also says so with a check, on Android (UX rule 4) */
    export let check = false;
    /** dimmed, not hidden: the layout does not move when it comes back */
    export let disabled = false;
    export let onTap: (event) => void = null;
    export let onLongPress: (event) => void = null;
    let className: string = null;
    export { className as class };

    $: checked = check && selected && __ANDROID__;
    // Android, read once when the native view is made. `flat` is the unelevated button, which takes the css background; outline and text
    // start without a fill, so a kind that has none shows none
    $: androidVariant = kind === 'outline' ? 'outline' : kind === 'text' ? 'text' : 'flat';
    // Android: with spans the css font-size is not applied to the text (the Material 14 stays), and the spans do not inherit it: the
    // button's text size is set natively, once its classes are applied
    let androidButton: NativeViewElementNode<View>;
    function applyFontSize() {
        const view = androidButton?.nativeView;
        const nativeView = view?.android;
        if (__ANDROID__ && nativeView instanceof android.widget.TextView && typeof view.style.fontSize === 'number') {
            nativeView.setTextSize(view.style.fontSize);
        }
    }
    afterUpdate(applyFontSize);
    $: buttonClass = classes('ui-btn', kind !== 'filled' && kind, size === 'small' && 'small', selected && 'selected', disabled && 'disabled', className);
</script>

<!-- always the same spans: a formatted string whose children come and go breaks the update -->
{#if __ANDROID__}
    {#key androidVariant}
        <mdbutton
            bind:this={androidButton}
            class={buttonClass}
            horizontalAlignment="left"
            isUserInteractionEnabled={!disabled}
            variant={androidVariant}
            {...$$restProps}
            on:loaded={applyFontSize}
            on:tap={(event) => onTap?.(event)}
            on:longPress={(event) => onLongPress?.(event)}>
            <span fontFamily={$fonts.ph} text={checked ? 'ph-check ' : ''} />
            <span fontFamily={iconFontFamily ?? $fonts.ph} text={icon ? icon + (label ? ' ' : '') : ''} />
            <span text={label ?? ''} />
        </mdbutton>
    {/key}
{:else}
    <label
        class={buttonClass}
        horizontalAlignment="left"
        isUserInteractionEnabled={!disabled}
        lineBreak="end"
        maxLines={1}
        {...$$restProps}
        on:tap={(event) => onTap?.(event)}
        on:longPress={(event) => onLongPress?.(event)}>
        <span fontFamily={$fonts.ph} text={checked ? 'ph-check ' : ''} />
        <span fontFamily={iconFontFamily ?? $fonts.ph} text={icon ? icon + (label ? ' ' : '') : ''} />
        <span text={label ?? ''} />
    </label>
{/if}
