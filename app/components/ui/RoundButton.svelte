<script lang="ts">
    // An icon button: 44 on the map, 40 in a bar, 32 compact. `floating` puts it on its own surface, as the map
    // buttons are: on iOS 26+ a system glass button (it reacts to touch as the system's do), elsewhere a label on
    // a `Surface`. The icon is the text, in the icon font.
    import { isGlass } from '~/helpers/theme';
    import { fonts } from '~/variables';
    import Surface from './Surface.svelte';
    import { classes } from './classes';

    export let icon: string;
    export let iconFontFamily: string = null;
    export let size: 'normal' | 'bar' | 'compact' | 'large' = 'normal';
    export let floating = false;
    /** on: a fill and a bold glyph */
    export let selected = false;
    /** the one main action of the surface: tinted */
    export let prominent = false;
    export let disabled = false;
    /** the glyph's colour when it says something (a red record dot); the css gives the default */
    export let color: string = null;
    /** degrees: the compass needle turns with the map */
    export let rotation = 0;
    export let onTap: (event) => void = null;
    export let onLongPress: (event) => void = null;
    let className: string = null;
    export { className as class };

    $: colorProps = color ? { color } : {};
    $: buttonClass = classes('ui-iconbtn', size !== 'normal' && size, selected && 'selected', prominent && 'prominent', disabled && 'disabled', floating && 'round');
</script>

{#if __IOS__ && isGlass && floating}
    <mdbutton
        class={classes(buttonClass, className)}
        fontFamily={iconFontFamily ?? $fonts.ph}
        isEnabled={!disabled}
        padding={0}
        {...colorProps}
        rotate={rotation}
        text={icon}
        variant={prominent ? 'prominentGlass' : 'glass'}
        {...$$restProps}
        on:tap={(event) => onTap?.(event)}
        on:longPress={(event) => onLongPress?.(event)} />
{:else if floating}
    <Surface class={className} horizontalAlignment="center" kind="floating" shape="round" verticalAlignment="middle" {...$$restProps}>
        <label
            class={buttonClass}
            fontFamily={iconFontFamily ?? $fonts.ph}
            isUserInteractionEnabled={!disabled}
            rotate={rotation}
            text={icon}
            {...colorProps}
            on:tap={(event) => onTap?.(event)}
            on:longPress={(event) => onLongPress?.(event)} />
    </Surface>
{:else}
    <label
        class={classes(buttonClass, className)}
        fontFamily={iconFontFamily ?? $fonts.ph}
        isUserInteractionEnabled={!disabled}
        rotate={rotation}
        text={icon}
        {...colorProps}
        {...$$restProps}
        on:tap={(event) => onTap?.(event)}
        on:longPress={(event) => onLongPress?.(event)} />
{/if}
