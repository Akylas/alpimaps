<script lang="ts">
    // The button of the design. iOS 26: the system's glass `mdbutton` (it reacts to the touch). Elsewhere a label: on Android
    // the sheet's pan gesture swallows a native button's touches. Looks, per platform, are all in `.ui-btn`.
    import { isGlass } from '~/helpers/theme';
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

    // iOS 26: the glass button of the system, which reacts to the touch. Filled, tonal and danger are tinted, the others stay flat
    $: glass = isGlass && (kind === 'filled' || kind === 'tonal' || kind === 'danger');
    $: checked = check && selected && __ANDROID__;
    $: buttonClass = classes('ui-btn', kind !== 'filled' && kind, size === 'small' && 'small', selected && 'selected', disabled && 'disabled', className);
</script>

<!-- always the same spans: a formatted string whose children come and go breaks the update -->
{#if glass}
    <!-- the system's glass button: its fill is the css background (the tint), the words the css colour -->
    <mdbutton
        class={buttonClass}
        horizontalAlignment="left"
        isEnabled={!disabled}
        variant={kind === 'filled' ? 'prominentGlass' : 'glass'}
        {...$$restProps}
        on:tap={(event) => onTap?.(event)}
        on:longPress={(event) => onLongPress?.(event)}>
        <span fontFamily={$fonts.ph} text={checked ? 'ph-check ' : ''} />
        <span fontFamily={iconFontFamily ?? $fonts.ph} text={icon ? icon + (label ? ' ' : '') : ''} />
        <span text={label ?? ''} />
    </mdbutton>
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
