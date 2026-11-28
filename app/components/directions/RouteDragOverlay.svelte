<script lang="ts">
    import { Color, Screen } from '@nativescript/core';
    import { routeDragState } from '~/mapModules/RouteDragModule';
    import { colors } from '~/variables';

    const HANDLE_SIZE = 44;
    const CHIP_WIDTH = 220;
    const CHIP_HEIGHT = 48;
    const CHIP_GAP = 12;
    const EDGE_MARGIN = 8;
    /** a finger on the top edge hides what is above it: the chip goes below */
    const CHIP_BELOW_Y = 140;

    let { colorOnPrimary, colorPrimary } = $colors;
    $: ({ colorOnPrimary, colorPrimary } = $colors);
    // empty until the theme is applied, which `Color` refuses
    $: handleFill = colorPrimary ? new Color(colorPrimary).setAlpha(90).hex : null;
    $: chipX = $routeDragState ? Math.min(Math.max($routeDragState.x - CHIP_WIDTH / 2, EDGE_MARGIN), Screen.mainScreen.widthDIPs - CHIP_WIDTH - EDGE_MARGIN) : 0;
    $: chipY = $routeDragState ? ($routeDragState.y < CHIP_BELOW_Y ? $routeDragState.y + HANDLE_SIZE / 2 + CHIP_GAP : $routeDragState.y - HANDLE_SIZE / 2 - CHIP_GAP - CHIP_HEIGHT) : 0;
</script>

<!-- over the map, never in the way of the touch it follows -->
{#if $routeDragState}
    <gridlayout
        backgroundColor={handleFill}
        borderColor="white"
        borderRadius={HANDLE_SIZE / 2}
        borderWidth={3}
        height={HANDLE_SIZE}
        horizontalAlignment="left"
        isUserInteractionEnabled={false}
        translateX={$routeDragState.x - HANDLE_SIZE / 2}
        translateY={$routeDragState.y - HANDLE_SIZE / 2}
        verticalAlignment="top"
        width={HANDLE_SIZE} />
    <label
        backgroundColor={colorPrimary}
        borderRadius={CHIP_HEIGHT / 2}
        color={colorOnPrimary}
        fontSize={13}
        height={CHIP_HEIGHT}
        horizontalAlignment="left"
        isUserInteractionEnabled={false}
        textAlignment="center"
        translateX={chipX}
        translateY={chipY}
        verticalAlignment="top"
        verticalTextAlignment="middle"
        visibility={$routeDragState.title ? 'visible' : 'collapse'}
        width={CHIP_WIDTH}>
        <!-- always the same spans: a formatted string whose children come and go breaks the update -->
        <span fontWeight="bold" text={$routeDragState.title ?? ''} />
        <span fontSize={11} text={$routeDragState.subtitle ? '\n' + $routeDragState.subtitle : ''} />
    </label>
{/if}
