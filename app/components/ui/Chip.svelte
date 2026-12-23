<script lang="ts">
    // A filter chip: a glyph and a word that switch something on or off, or run a small action (Download, Rescan). Plain, not glass.
    // On is a fill and a bold label, and on Android a check too (UX rule 4); a hold refines it (rule 3), the caller says so.
    // It is the platform's button: iOS 26 the glass `mdbutton` (not the compact one), Android the Material one; iOS before 26 a label.
    import { isGlass } from '~/helpers/theme';
    import { fonts } from '~/variables';
    import Button from './Button.svelte';
    import { classes, selectedCheck } from './classes';

    export let label: string;
    export let icon: string = null;
    export let selected = false;
    /** dimmed, not hidden */
    export let disabled = false;
    /** a small fact or link inside a card: 24 high, flat on every platform (the glass is for what floats) */
    export let compact = false;
    export let onTap: (event) => void = null;
    export let onLongPress: (event) => void = null;
    let className: string = null;
    export { className as class };

</script>

<!-- iOS 26: the system's glass button, which reacts to the touch; on is the tonal one -->
{#if __IOS__ && isGlass && !compact}
    <Button class={classes('ui-fchip-glass', className)} kind={selected ? 'tonal' : 'outline'} size="small" {icon} {label} {selected} {disabled} {onTap} {onLongPress} {...$$restProps} />
{:else if __ANDROID__}
    <Button base="ui-fchip" check={true} class={classes(compact && 'compact', className)} {icon} {label} {selected} {disabled} {onTap} {onLongPress} {...$$restProps} />
{:else}
    <label
        class={classes('ui-fchip', selected && 'selected', compact && 'compact', disabled && 'disabled', className)}
        isUserInteractionEnabled={!disabled}
        lineBreak="end"
        maxLines={1}
        {...$$restProps}
        on:tap={(event) => onTap?.(event)}
        on:longPress={(event) => onLongPress?.(event)}
    >
        <span fontFamily={$fonts.ph} text={selectedCheck(selected)} />
        <span fontFamily={$fonts.ph} text={icon ? icon + ' ' : ''} />
        <span text={label} />
    </label>
{/if}
