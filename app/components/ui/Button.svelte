<script lang="ts">
    // The button of the design. A label and not an `mdbutton`: inside a sheet the sheet's pan gesture swallows
    // a native button's touches. Looks, per platform, are all in `.ui-btn`.
    import { Color } from '@nativescript/core';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import type { GridLayout } from '@nativescript/core';
    import { isGlass } from '~/helpers/theme';
    import { colors, fonts } from '~/variables';
    import { type ButtonKind, classes } from './classes';
    import { fitGlass, interactiveGlass } from './glass';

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

    let wrapper: NativeViewElementNode<GridLayout>;
    // iOS 26: the glass of the system, which reacts to the touch. Filled and tonal are tinted, the others stay flat
    $: glass = isGlass && (kind === 'filled' || kind === 'tonal' || kind === 'danger');
    $: tint = kind === 'tonal' ? new Color($colors.colorPrimary).setAlpha(70) : new Color(kind === 'danger' ? $colors.colorError : $colors.colorPrimary);
    $: checked = check && selected && __ANDROID__;
    $: buttonClass = classes('ui-btn', kind !== 'filled' && kind, size === 'small' && 'small', selected && 'selected', disabled && 'disabled', glass && 'glass', className);
</script>

<!-- always the same spans: a formatted string whose children come and go breaks the update -->
{#if glass}
    <!-- the glass is the view's own, the label on it draws the words -->
    <gridlayout
        bind:this={wrapper}
        class={buttonClass}
        horizontalAlignment="left"
        isUserInteractionEnabled={!disabled}
        {...{ iosGlassEffect: interactiveGlass(tint) }}
        {...$$restProps}
        on:layoutChanged={() => fitGlass(wrapper.nativeView)}
        on:tap={(event) => onTap?.(event)}
        on:longPress={(event) => onLongPress?.(event)}>
        <label class="ui-btn-text" horizontalAlignment="center" lineBreak="end" maxLines={1} verticalAlignment="middle">
            <span fontFamily={$fonts.ph} text={checked ? 'ph-check ' : ''} />
            <span fontFamily={iconFontFamily ?? $fonts.ph} text={icon ? icon + (label ? ' ' : '') : ''} />
            <span text={label ?? ''} />
        </label>
    </gridlayout>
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
