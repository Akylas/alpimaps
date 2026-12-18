<script lang="ts">
    // The button of the design. iOS 26: the system's `mdbutton` for every kind (it reacts to the touch). Elsewhere a label: on Android
    // the sheet's pan gesture swallows a native button's touches. Looks, per platform, are all in `.ui-btn`.
    import { isGlass } from '~/helpers/theme';
    import { colors, fonts } from '~/variables';
    import { buttonInk } from './buttonInk';
    import { type ButtonKind, classes } from './classes';

    export let kind: ButtonKind = 'filled';
    export let size: 'normal' | 'small' = 'normal';
    export let label: string = null;
    export let icon: string = null;
    export let iconFontFamily: string = null;
    /** the glyph's colour when it is not the words' (a calendar in the accent over a plain date) */
    export let iconColor: string = null;
    /** a toggle that is on: Android morphs it to a rounded square, e-ink fills it */
    export let selected = false;
    /** a toggle that is on also says so with a check, on Android (UX rule 4) */
    export let check = false;
    /** dimmed, not hidden: the layout does not move when it comes back */
    export let disabled = false;
    /** the colour of the words when it says something (a setting's strength); the kind gives the default */
    export let color: string = null;
    export let onTap: (event) => void = null;
    export let onLongPress: (event) => void = null;
    let className: string = null;
    export { className as class };

    // iOS 26: the system's button, which reacts to the touch. Filled is the tinted glass, tonal and danger a glass tinted by their css
    // background, outline the thin glass, text no glass at all
    $: variant = kind === 'filled' ? 'prominentGlass' : kind === 'text' ? 'plain' : 'glass';
    // a formatted string takes the system's foreground, which goes dark when disabled or under a presented popover: its spans carry the colour
    $: ink = color ?? buttonInk(kind, $colors);
    $: colorProps = color ? { color } : {};
    $: iconInk = iconColor ?? ink;
    $: iconProps = iconColor ? { color: iconColor } : {};
    $: checked = check && selected && __ANDROID__;
    $: buttonClass = classes('ui-btn', kind !== 'filled' && kind, size === 'small' && 'small', selected && 'selected', disabled && 'disabled', isGlass && 'glass', className);
</script>

<!-- always the same spans: a formatted string whose children come and go breaks the update -->
{#if isGlass}
    <!-- the system's button: its fill is the css background (the tint). The variant is read once when the native view is made: another kind is another view -->
    {#key variant}
        <mdbutton
            class={buttonClass}
            horizontalAlignment="left"
            isEnabled={!disabled}
            {variant}
            {...colorProps}
            {...$$restProps}
            on:tap={(event) => onTap?.(event)}
            on:longPress={(event) => onLongPress?.(event)}>
            <span color={ink} fontFamily={$fonts.ph} text={checked ? 'ph-check ' : ''} />
            <span color={iconInk} fontFamily={iconFontFamily ?? $fonts.ph} text={icon ? icon + (label ? ' ' : '') : ''} />
            <span color={ink} text={label ?? ''} />
        </mdbutton>
    {/key}
{:else}
    <label
        class={buttonClass}
        horizontalAlignment="left"
        isUserInteractionEnabled={!disabled}
        lineBreak="end"
        maxLines={1}
        {...colorProps}
        {...$$restProps}
        on:tap={(event) => onTap?.(event)}
        on:longPress={(event) => onLongPress?.(event)}>
        <span fontFamily={$fonts.ph} text={checked ? 'ph-check ' : ''} />
        <span fontFamily={iconFontFamily ?? $fonts.ph} text={icon ? icon + (label ? ' ' : '') : ''} {...iconProps} />
        <span text={label ?? ''} />
    </label>
{/if}
