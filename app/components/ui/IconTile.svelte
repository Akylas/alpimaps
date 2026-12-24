<script lang="ts">
    // A small tile with a glyph over one word, floating over a map (the icon choices of an item's form). The glyph may come from any icon
    // font and carry its own colour (the item's). The platform's button: iOS 26 the system's glass one (it reacts to the touch), Android the Material one, before 26 a tile.
    import { isGlass } from '~/helpers/theme';
    import { colors, fonts } from '~/variables';
    import { classes } from './classes';

    export let icon: string;
    export let iconFontFamily: string = null;
    export let iconSize = 22;
    /** the glyph is plain text (a size), not an icon */
    export let plain = false;
    /** the glyph's colour when it says something (the item's colour); the css gives the default */
    export let iconColor: string = null;
    export let label: string;
    export let onTap: (event) => void = null;
    export let onLongPress: (event) => void = null;
    let className: string = null;
    export { className as class };

    $: glyphColor = iconColor ?? $colors.colorOnSurface;
    $: glyphProps = { ...(iconColor ? { color: iconColor } : {}), fontFamily: plain ? undefined : (iconFontFamily ?? $fonts.ph) };
</script>

{#if __IOS__ && isGlass}
    <mdbutton class={classes('ui-tile', 'glass', className)} padding={0} variant="glass" {...$$restProps} on:tap={(event) => onTap?.(event)} on:longPress={(event) => onLongPress?.(event)}>
        <span color={glyphColor} fontSize={iconSize} text={icon} {...glyphProps} />
        <span color={$colors.colorOnSurface} fontSize={10} text={'\n' + label} />
    </mdbutton>
{:else if __ANDROID__}
    <mdbutton class={classes('ui-tile', className)} padding={0} variant="flat" {...$$restProps} on:tap={(event) => onTap?.(event)} on:longPress={(event) => onLongPress?.(event)}>
        <span color={glyphColor} fontSize={iconSize} text={icon} {...glyphProps} />
        <span color={$colors.colorOnSurface} fontSize={10} text={'\n' + label} />
    </mdbutton>
{:else}
    <gridlayout class={classes('ui-tile', className)} columns="auto" rows="*,auto" {...$$restProps} on:tap={(event) => onTap?.(event)} on:longPress={(event) => onLongPress?.(event)}>
        <label class="ui-tile-icon" fontSize={iconSize} text={icon} {...glyphProps} />
        <label class="ui-tile-label" lineBreak="end" maxLines={1} row={1} text={label} />
    </gridlayout>
{/if}
