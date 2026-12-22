<script lang="ts">
    // The bottom of the directions panel: the grabber of the expanded panel, and all that remains of it once collapsed (the route as a summary).
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { AccessibilityRole, type GridLayout, type SwipeGestureEventData } from '@nativescript/core';
    import { updateContentDescription } from '@nativescript/core/accessibility';
    import { afterUpdate } from 'svelte';
    import { lc } from '~/helpers/locale';
    import { colors, fontScaleMaxed, fonts } from '~/variables';

    /** The grabber of the expanded panel: the handle, with room to take hold of it */
    const GRABBER_HEIGHT = 28;

    export let panelState: 'hidden' | 'expanded' | 'collapsed';
    /** the height of the strip once collapsed, and the blank cap that ends up under the status bar */
    export let stripHeight: number;
    export let stripCap: number;
    export let loading = false;
    export let summary: { icon: string; text: string };
    export let onTap: () => void;
    export let onSwipe: (event: SwipeGestureEventData) => void;

    let { colorOnSurface } = $colors;
    $: ({ colorOnSurface } = $colors);

    // Android keeps the first label of a view: the content description is made again when the state changes it
    let grabber: NativeViewElementNode<GridLayout>;
    afterUpdate(() => {
        if (__ANDROID__ && grabber?.nativeView) {
            updateContentDescription(grabber.nativeView, true);
        }
    });
</script>

<!-- the grabber of the expanded panel, and all that remains of it once collapsed -->
<gridlayout
    bind:this={grabber}
    accessible={true}
    accessibilityLabel={lc(panelState === 'expanded' ? 'directions_collapse' : 'directions_expand')}
    accessibilityRole={AccessibilityRole.Button}
    columns="*,auto"
    height={panelState === 'collapsed' ? stripHeight + stripCap : GRABBER_HEIGHT}
    ios:iosIgnoreSafeArea={true}
    isEnabled={!loading}
    rows="auto,*"
    on:tap={onTap}
    on:swipe={onSwipe}>
    <absolutelayout class="ui-grabber" colSpan={2} marginTop={panelState === 'collapsed' ? stripCap + 1 : 6} verticalAlignment="top" />
    <label
        class="ignoreA11yFontScale"
        color={colorOnSurface}
        fontSize={15 * $fontScaleMaxed}
        lineBreak="end"
        marginLeft={16}
        maxLines={1}
        row={1}
        verticalTextAlignment="center"
        visibility={panelState === 'collapsed' ? 'visible' : 'hidden'}>
        <span fontFamily={$fonts.ph} fontSize={18 * $fontScaleMaxed} text={summary.icon + '  '} />
        <span text={summary.text} />
    </label>
    <label
        class="ignoreA11yFontScale"
        col={1}
        color={colorOnSurface}
        fontFamily={$fonts.ph}
        fontSize={20 * $fontScaleMaxed}
        marginRight={16}
        row={1}
        text="ph-caret-down"
        verticalTextAlignment="center"
        visibility={panelState === 'collapsed' ? 'visible' : 'hidden'} />
</gridlayout>
