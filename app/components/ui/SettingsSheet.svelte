<script lang="ts">
    // The docked sheet for the settings that belong to a view (COMPONENTS.md "Tabbed settings sheet"): peak finder, map options,
    // 3D terrain. Top to bottom: an optional header (a close button, or what the `headerEnd` slot puts at its end), icon tabs, optional
    // quick switches, then the default slot, which holds the
    // sections (a collectionview, so the rows are not all built while the sheet opens). The tabs and switches lie over the list, which
    // keeps room for them: they slide away while it scrolls down and back as soon as it scrolls up (the list takes `use:scrollBar`).
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import type { CollectionView } from '@nativescript-community/ui-collectionview';
    import { AccessibilityRole, Color, type EventData, type GridLayout } from '@nativescript/core';
    import { onMount } from 'svelte';
    import { quickReturn } from '~/components/common/quickReturn';
    import { lc } from '~/helpers/locale';
    import { isEInk, isGlass } from '~/helpers/theme';
    import { colors, fonts, screenHeightDips, windowInset } from '~/variables';
    import { SHEET_HANDLE_SPACE, bottomSafeInset } from './metrics';
    import { classes } from './classes';
    import QuickToggles from './QuickToggles.svelte';
    import RoundButton from './RoundButton.svelte';
    import TabStrip from './TabStrip.svelte';

    export let title: string = null;
    export let subtitle: string = null;
    /** the icon of the header: a Phosphor glyph */
    export let icon: string = null;
    /** with a header, the close button */
    export let onClose: () => void = null;
    export let tabs: { id: string; title: string; icon: string; activeIcon?: string }[] = null;
    export let selected: string = null;
    export let onSelect: (id: string) => void = null;
    export let toggles: { id: string; icon: string; title: string; on: boolean; onToggle: () => void; onLongPress?: () => void }[] = null;
    /** a part of the screen height */
    export let heightRatio = 0.4;
    /** the system back (Android) goes here first: true when it went back inside the sheet, which then stays open */
    export let onBack: () => boolean = null;

    // the tone of the sheet: solid on Android, just the blur on iOS
    $: sheetTone = new Color($colors.colorSurfaceContainerLow);
    $: barTone = (__IOS__ ? sheetTone.setAlpha(0) : sheetTone).hex;
    // not in the svelte-native element typings yet: a spread keeps it out of the type check
    const blurProps = { iosBlurEffect: 'system-ultra-thin-material' };

    // air between the bar and the first row of the list
    const BAR_GAP = 8;
    let barHolder: NativeViewElementNode<GridLayout>;
    let barHeight = 0;
    const lists = new Set<NativeViewElementNode<CollectionView>>();

    // the list starts under the bar: its height is only known once laid out
    $: topSpace = title ? 0 : SHEET_HANDLE_SPACE;
    $: listPadding = barHolder ? barHeight + BAR_GAP : topSpace;
    function padLists(height: number) {
        lists.forEach((list) => (list.nativeView.paddingTop = height));
    }
    $: padLists(listPadding);

    // each tab starts at the top of its own list, with the bar shown
    $: if (selected !== undefined) {
        const holder = barHolder?.nativeView;
        if (holder) {
            holder.cancelAllAnimations();
            holder.translateY = 0;
            holder.visibility = 'visible';
        }
    }

    // Android: the bottom sheet raises the system back on its view
    let sheet: NativeViewElementNode<GridLayout>;
    function handleBackPressed(event: EventData & { cancel?: boolean }) {
        if (onBack?.()) {
            event.cancel = true;
        }
    }
    onMount(() => {
        const view = sheet.nativeView;
        view.on('activityBackPressed', handleBackPressed);
        return () => view.off('activityBackPressed', handleBackPressed);
    });

    function scrollBar(node: NativeViewElementNode<CollectionView>) {
        lists.add(node);
        node.nativeView.paddingTop = listPadding;
        const action = quickReturn(node, { bar: () => barHolder?.nativeView, height: () => barHeight, hideAfter: () => barHeight / 2 });
        return {
            destroy() {
                lists.delete(node);
                action.destroy();
            }
        };
    }
</script>

<!-- the gesturerootview lets a slider drag reach the slider instead of the sheet's pan gesture -->
<gesturerootview
    class={classes('bottomsheet', 'ui-settings-sheet', !title && 'no-header', isGlass && 'glass')}
    height={Math.round(screenHeightDips * heightRatio)}
    rows="auto,*"
    bind:this={sheet}
    {...$$restProps}
>
    {#if title}
        <gridlayout class="ui-sheet-header" columns="auto,*,auto">
            <label class="ui-sheet-header-icon" fontFamily={$fonts.ph} text={icon ?? ''} visibility={icon ? 'visible' : 'collapse'} />
            <!-- one label, two spans: the title is read first, the subtitle under it -->
            <label accessibilityRole={AccessibilityRole.Header} col={1} lineBreak="end" maxLines={2} verticalAlignment="middle">
                <span color={$colors.colorOnSurface} fontSize={18} fontWeight={__ANDROID__ ? 500 : 600} text={title} />
                <span color={isEInk ? 'black' : $colors.colorOnSurfaceVariant} fontSize={13} text={subtitle ? '\n' + subtitle : ''} />
            </label>
            <stacklayout col={2} orientation="horizontal" verticalAlignment="middle">
                <slot name="headerEnd">
                    <RoundButton accessibilityLabel={lc('close')} icon="ph-x" onTap={() => onClose?.()} visibility={onClose ? 'visible' : 'collapse'} />
                </slot>
            </stacklayout>
        </gridlayout>
    {/if}
    <!-- the list reaches under the home indicator and the gesture bar; the tabs lie over it and slide away on a scroll down -->
    <gridlayout marginBottom={-bottomSafeInset()} row={1}>
        <slot {scrollBar} />
        {#if tabs?.length || toggles?.length}
            <!-- the bar is the tone of the sheet (a little see-through on iOS) -->
            <gridlayout bind:this={barHolder} class="ui-sheet-bar" verticalAlignment="top" on:layoutChanged={() => (barHeight = barHolder?.nativeView.getActualSize().height ?? 0)}>
                <gridlayout class="ui-sheet-bar-tone" backgroundColor={barTone} paddingTop={topSpace} rows="auto,auto" {...blurProps}>
                    {#if tabs?.length}
                        <TabStrip class="ui-sheet-part" {onSelect} {selected} {tabs} />
                    {/if}
                    {#if toggles?.length}
                        <QuickToggles class="ui-sheet-part" compact row={1} {toggles} />
                    {/if}
                </gridlayout>
            </gridlayout>
        {/if}
    </gridlayout>
</gesturerootview>
