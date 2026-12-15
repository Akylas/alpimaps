<script lang="ts">
    // An icon button: 44 on the map, 40 in a bar, 32 compact. `floating` puts it on its own surface (glass on
    // iOS 26+), as the map buttons are. The icon is the label's text in the icon font.
    import { colors, fonts } from '~/variables';
    import Surface from './Surface.svelte';
    import { classes } from './classes';

    export let icon: string;
    export let size: 'normal' | 'bar' | 'compact' | 'large' = 'normal';
    export let floating = false;
    /** on: a fill and a bold glyph */
    export let selected = false;
    /** the one main action of the surface: tinted */
    export let prominent = false;
    export let disabled = false;
    /** degrees: the compass needle turns with the map */
    export let rotation = 0;
    export let onTap: (event) => void = null;
    export let onLongPress: (event) => void = null;
    let className: string = null;
    export { className as class };

    $: buttonClass = classes('ui-iconbtn', size !== 'normal' && size, selected && 'selected', prominent && 'prominent', disabled && 'disabled', floating && 'round');
</script>

{#if floating}
    <Surface class={className} interactive={true} kind="floating" shape="round" tint={prominent ? $colors.colorPrimary : null} {...$$restProps}>
        <label
            class={buttonClass}
            fontFamily={$fonts.mdi}
            isUserInteractionEnabled={!disabled}
            rotate={rotation}
            text={icon}
            on:tap={(event) => onTap?.(event)}
            on:longPress={(event) => onLongPress?.(event)} />
    </Surface>
{:else}
    <label
        class={classes(buttonClass, className)}
        fontFamily={$fonts.mdi}
        isUserInteractionEnabled={!disabled}
        rotate={rotation}
        text={icon}
        {...$$restProps}
        on:tap={(event) => onTap?.(event)}
        on:longPress={(event) => onLongPress?.(event)} />
{/if}
