<script lang="ts">
    // The docked sheet for the settings that belong to a view (COMPONENTS.md "Tabbed settings sheet"): peak finder, map options,
    // 3D terrain. Top to bottom: an optional header, icon tabs, optional quick switches, then the default slot, which holds the
    // sections (a collectionview, so the rows are not all built while the sheet opens). The tabs and switches lie over the list, which
    // keeps room for them: they slide away while it scrolls down and back as soon as it scrolls up (the list takes `use:scrollBar`).
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import type { CollectionView } from '@nativescript-community/ui-collectionview';
    import { Color, type GridLayout } from '@nativescript/core';
    import { quickReturn } from '~/components/common/quickReturn';
    import { isGlass } from '~/helpers/theme';
    import { colors, fonts, screenHeightDips, windowInset } from '~/variables';
    import { SHEET_HANDLE_ANDROID, SHEET_HANDLE_SPACE, bottomSafeInset } from './metrics';
    import { classes } from './classes';
    import QuickToggles from './QuickToggles.svelte';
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

    // the tone of the sheet: solid on Android, just the blur on iOS
    $: sheetTone = new Color($colors.colorSurfaceContainerLow);
    $: barTone = (__IOS__ ? sheetTone.setAlpha(0) : sheetTone).hex;

    // air between the bar and the first row of the list
    const BAR_GAP = 8;
    let barHolder: NativeViewElementNode<GridLayout>;
    let barHeight = 0;
    const lists = new Set<NativeViewElementNode<CollectionView>>();

    // the list starts under the bar: its height is only known once laid out
    $: topSpace = title ? 0 : SHEET_HANDLE_SPACE;
    $: listPadding = barHolder ? barHeight + BAR_GAP : topSpace;
    function padLists(height: number) {
        lists.forEach((list) => {
            list.nativeView.paddingTop = height;
            // the list was laid out without the padding: its first row is still at the top, under the bar
            if (__ANDROID__) {
                list.nativeView.scrollToIndex(0, false);
            }
        });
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

    // iOS: a plain system blur behind the bar, so the rows under it do not show through
    function blurBackground(node: NativeViewElementNode<GridLayout>) {
        if (!__IOS__) {
            return;
        }
        const addBlur = () => {
            const view = node.nativeView.ios as UIView;
            const blur = UIVisualEffectView.alloc().initWithEffect(UIBlurEffect.effectWithStyle(UIBlurEffectStyle.SystemUltraThinMaterial));
            blur.autoresizingMask = UIViewAutoresizing.FlexibleWidth | UIViewAutoresizing.FlexibleHeight;
            blur.frame = view.bounds;
            view.insertSubviewAtIndex(blur, 0);
        };
        node.nativeView.on('loaded', addBlur);
        return {
            destroy() {
                node.nativeView?.off('loaded', addBlur);
            }
        };
    }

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
<gesturerootview class={classes('bottomsheet', 'ui-settings-sheet', !title && 'no-header', isGlass && 'glass')} height={Math.round(screenHeightDips * heightRatio)} marginTop={__ANDROID__ && !title ? -SHEET_HANDLE_ANDROID : 0} rows="auto,*" {...$$restProps}>
    {#if title}
        <gridlayout class="ui-sheet-header" columns="auto,*,auto">
            <label class="ui-sheet-header-icon" fontFamily={$fonts.ph} text={icon ?? ''} visibility={icon ? 'visible' : 'collapse'} />
            <stacklayout col={1} verticalAlignment="middle">
                <label class="ui-sheet-header-title" lineBreak="end" maxLines={1} text={title} />
                <label class="ui-sheet-header-subtitle" lineBreak="end" maxLines={1} text={subtitle ?? ''} visibility={subtitle ? 'visible' : 'collapse'} />
            </stacklayout>
            <label class="ui-iconbtn" col={2} fontFamily={$fonts.ph} text="ph-x" visibility={onClose ? 'visible' : 'collapse'} on:tap={() => onClose?.()} />
        </gridlayout>
    {/if}
    <!-- the list reaches under the home indicator and the gesture bar; the tabs lie over it and slide away on a scroll down -->
    <gridlayout marginBottom={-bottomSafeInset()} row={1}>
        <slot {scrollBar} />
        {#if tabs?.length || toggles?.length}
            <!-- the bar is the tone of the sheet (a little see-through on iOS) -->
            <gridlayout bind:this={barHolder} class="ui-sheet-bar" verticalAlignment="top" on:layoutChanged={() => (barHeight = barHolder?.nativeView.getActualSize().height ?? 0)}>
                <gridlayout class="ui-sheet-bar-tone" backgroundColor={barTone} paddingTop={topSpace} rows="auto,auto" use:blurBackground>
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
