<script lang="ts">
    import type { AbsoluteLayout, View } from '@nativescript/core';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { getMapContext } from '~/mapModules/MapModule';
    import { routeDragState } from '~/mapModules/RouteDragModule';
    import { colors } from '~/variables';

    const mapContext = getMapContext();

    const DOT_SIZE = 28;
    const CHIP_WIDTH = 220;
    const CHIP_HEIGHT = 48;
    const CHIP_GAP = 14;
    const EDGE_MARGIN = 8;
    /** a finger on the top edge hides what is above it: the chip goes below */
    const CHIP_BELOW_Y = 140;

    let { colorOnPrimary, colorPrimary } = $colors;
    $: ({ colorOnPrimary, colorPrimary } = $colors);

    let container: NativeViewElementNode<AbsoluteLayout>;
    // the map, not the screen: the window of a Mac is smaller
    let containerWidth = 0;
    // the touch is measured from the map view's corner, the children of this layout from its own: on iOS the layout starts
    // below the safe area (the title bar of a Mac window), the map view under it. Both are children of the same parent
    let origin = { x: 0, y: 0 };
    let dragging = false;
    function frameOrigin(view: View) {
        const frame = view?.nativeViewProtected?.frame;
        return frame ? { x: frame.origin.x, y: frame.origin.y } : null;
    }
    function updateOrigin() {
        const mapOrigin = frameOrigin(mapContext.getMapView());
        const ownOrigin = frameOrigin(container?.nativeView);
        origin = __IOS__ && mapOrigin && ownOrigin ? { x: mapOrigin.x - ownOrigin.x, y: mapOrigin.y - ownOrigin.y } : { x: 0, y: 0 };
    }
    // once per drag: the layouts do not move while a finger is down
    $: if ($routeDragState && !dragging) {
        dragging = true;
        updateOrigin();
    } else if (!$routeDragState) {
        dragging = false;
    }
    function onLayoutChanged() {
        containerWidth = container?.nativeView?.getActualSize().width ?? 0;
    }
    $: dotX = $routeDragState ? $routeDragState.x + origin.x : 0;
    $: dotY = $routeDragState ? $routeDragState.y + origin.y : 0;
    $: chipX = $routeDragState ? Math.min(Math.max(dotX - CHIP_WIDTH / 2, EDGE_MARGIN), Math.max(containerWidth - CHIP_WIDTH - EDGE_MARGIN, EDGE_MARGIN)) : 0;
    $: chipY = $routeDragState ? (dotY < CHIP_BELOW_Y ? dotY + DOT_SIZE / 2 + CHIP_GAP : dotY - DOT_SIZE / 2 - CHIP_GAP - CHIP_HEIGHT) : 0;
</script>

<!--
    What the finger drags: a dot where the waypoint will land, and above it what the detour costs. Placed with left and top
    in a layout of the map's size, so each keeps its own size. Never in the way of the touch it follows.
    The safe area is ignored for its children, `origin` takes the rest of the layout's own shift into account.
-->
<absolutelayout bind:this={container} ios:iosIgnoreSafeArea={true} isUserInteractionEnabled={false} on:layoutChanged={onLayoutChanged}>
    {#if $routeDragState}
        <gridlayout
            backgroundColor={colorPrimary}
            borderColor="white"
            borderRadius={DOT_SIZE / 2}
            borderWidth={3}
            height={DOT_SIZE}
            isUserInteractionEnabled={false}
            left={dotX - DOT_SIZE / 2}
            top={dotY - DOT_SIZE / 2}
            width={DOT_SIZE} />
        <label
            backgroundColor={colorPrimary}
            borderRadius={CHIP_HEIGHT / 2}
            color={colorOnPrimary}
            fontSize={13}
            height={CHIP_HEIGHT}
            isUserInteractionEnabled={false}
            left={chipX}
            textAlignment="center"
            top={chipY}
            verticalTextAlignment="middle"
            visibility={$routeDragState.title ? 'visible' : 'collapse'}
            width={CHIP_WIDTH}>
            <!-- always the same spans: a formatted string whose children come and go breaks the update -->
            <span fontWeight="bold" text={$routeDragState.title ?? ''} />
            <span fontSize={11} text={$routeDragState.subtitle ? '\n' + $routeDragState.subtitle : ''} />
        </label>
    {/if}
</absolutelayout>
