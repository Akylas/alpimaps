<script lang="ts">
    // The row after a lone first point of the directions panel: searching it adds the other end, no need to tap the map. It sits where the
    // second point will be, so it draws the same line of the route.
    import { isEInk } from '~/helpers/theme';
    import { lc } from '~/helpers/locale';
    import { colors, fontScaleMaxed, fonts } from '~/variables';

    /** the height of the pill, with the font scale applied */
    export let pointHeight: number;
    export let onSearch: (event: unknown) => void;

    let { colorError, colorOnSurface, colorOnSurfaceVariant } = $colors;
    $: ({ colorError, colorOnSurface, colorOnSurfaceVariant } = $colors);
</script>

<gridlayout columns="30,*" {...$$restProps}>
    <canvaslabel color={colorOnSurface}>
        <cspan fontFamily={$fonts.ph} fontSize={12 * $fontScaleMaxed} horizontalAlignment="center" text="ph-dots-three-vertical" verticalAlignment="top" />
        <cspan color={isEInk ? colorOnSurface : colorError} fontFamily={$fonts.phf} fontSize={22 * $fontScaleMaxed} horizontalAlignment="center" text="phf-map-pin" verticalAlignment="middle" />
    </canvaslabel>
    <gridlayout class="dir-point empty" col={1} height={pointHeight} on:tap={onSearch}>
        <label class="dir-point-title ignoreA11yFontScale" color={colorOnSurfaceVariant} fontSize={15 * $fontScaleMaxed} lineBreak="end" marginLeft={16} maxLines={1} text={lc('search_destination')} />
    </gridlayout>
</gridlayout>
