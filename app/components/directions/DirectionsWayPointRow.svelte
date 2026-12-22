<script lang="ts">
    // A point of the route in the directions panel: the line of the route (where it starts, the stops, where it ends) and the pill with its name,
    // which opens the search to replace it, to show it on the map and to remove it.
    import { isEInk } from '~/helpers/theme';
    import { lc } from '~/helpers/locale';
    import { formatter } from '~/mapModules/ItemFormatter';
    import type { DirectionWayPoint } from '~/models/Item';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import { colors, fontScaleMaxed, fonts } from '~/variables';

    export let item: DirectionWayPoint;
    /** the height of the pill, with the font scale applied */
    export let pointHeight: number;
    export let onSearch: (event: unknown) => void;
    export let onToggleShowOnMap: () => void;
    export let onDelete: () => void;

    let { colorError, colorOnSurface, colorOnSurfaceVariant, colorPrimary } = $colors;
    $: ({ colorError, colorOnSurface, colorOnSurfaceVariant, colorPrimary } = $colors);
</script>

<gridlayout columns="30,*">
    <!-- the line of the route: where it starts, the stops, where it ends -->
    <canvaslabel color={colorOnSurface}>
        <cspan
            fontFamily={$fonts.ph}
            fontSize={12 * $fontScaleMaxed}
            horizontalAlignment="center"
            text="ph-dots-three-vertical"
            verticalAlignment="top"
            visibility={item.properties.isStart ? 'hidden' : 'visible'} />
        <cspan
            fontFamily={$fonts.ph}
            fontSize={12 * $fontScaleMaxed}
            horizontalAlignment="center"
            text="ph-dots-three-vertical"
            verticalAlignment="bottom"
            visibility={item.properties.isStop ? 'hidden' : 'visible'} />
        <cspan
            color={isEInk ? colorOnSurface : item.properties.isStop ? colorError : item.properties.isStart ? colorPrimary : colorOnSurfaceVariant}
            fontFamily={item.properties.isStart ? $fonts.ph : $fonts.phf}
            fontSize={(item.properties.isStop ? 22 : item.properties.isStart ? 20 : 10) * $fontScaleMaxed}
            horizontalAlignment="center"
            text={item.properties.isStop ? 'phf-map-pin' : item.properties.isStart ? 'ph-target' : 'phf-circle'}
            verticalAlignment="middle" />
    </canvaslabel>
    <gridlayout class="dir-point" col={1} columns="auto,*,auto,auto" height={pointHeight} on:tap={onSearch}>
        <label class="dir-point-grip" fontFamily={$fonts.ph} text="ph-dots-six-vertical" />
        <label class="dir-point-title ignoreA11yFontScale" col={1} fontSize={15 * $fontScaleMaxed} lineBreak="end" maxLines={1} text={formatter.getItemTitle(item)} />
        <RoundButton accessibilityLabel={lc('show_on_map')} col={2} icon="ph-eye" plain={true} selected={item.properties.showOnMap} size="compact" onTap={onToggleShowOnMap} />
        <RoundButton accessibilityLabel={lc('remove_waypoint')} col={3} icon="ph-trash" plain={true} size="compact" onTap={onDelete} />
    </gridlayout>
</gridlayout>
