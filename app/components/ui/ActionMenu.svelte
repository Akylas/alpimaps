<script lang="ts">
    // The popover menu of the design (COMPONENTS.md, "Popover menus"): a header, up to three big actions, one list in groups.
    // One page of it: an action with a `page` is reported like any other, and `showActionMenu` opens that page in a popover of
    // its own at the same anchor, with `back` set (an arrow in the header that reports `MENU_BACK`). The panel itself is the
    // system's on iOS, see `_action-menu.scss`.
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { Screen, type View } from '@nativescript/core';
    import { fonts } from '~/variables';
    import QuickToggles from './QuickToggles.svelte';
    import { MENU_BACK, type MenuAction, type MenuPage, layoutActionMenu, menuMetrics, menuWidth } from './menuLayout';
    import { classes } from './classes';

    export let page: MenuPage;
    export let onPick: (action: MenuAction) => void;
    /** the width of the first page: a sub menu keeps it */
    export let width = menuWidth(page);
    /** the page was opened from another one: the header has a back arrow */
    export let back = false;
    /** dp, the list scrolls when the menu is taller */
    export let maxHeight = Screen.mainScreen.heightDIPs * 0.7;

    let root: NativeViewElementNode<View>;
    // the room the system gives the popover: on iOS it shrinks it to fit beside its anchor, and the list scrolls instead of being cut
    let frameHeight = Infinity;

    $: layout = layoutActionMenu(page.actions, page.bigActions ?? 0);
    $: ({ height, listHeight } = menuMetrics(layout, Math.min(maxHeight, frameHeight)));
    $: bigTiles = layout.big.map((action) => ({ id: action.id, icon: action.icon ?? '', title: action.name, on: false, onToggle: () => onPick(action) }));

    function fitFrame() {
        const frame = root?.nativeView?.getActualSize().height;
        if (__IOS__ && frame > 0 && frame + 1 < height) {
            frameHeight = frame;
        }
    }
</script>

<!-- the safe area is the popover's own: next to the status bar the system would otherwise inset the content -->
<gesturerootview bind:this={root} columns="auto" ios:iosIgnoreSafeArea={true} rows="auto" on:layoutChanged={fitFrame}>
    <stacklayout class="ui-menu" {width}>
        <gridlayout class="ui-menu-header" columns="auto,*" visibility={page.title ? 'visible' : 'collapse'} on:tap={() => back && onPick(MENU_BACK)}>
            <label class="ui-menu-back" fontFamily={$fonts.ph} text="ph-caret-left" verticalAlignment="middle" visibility={back ? 'visible' : 'collapse'} />
            <label class="ui-menu-tile" fontFamily={page.iconFontFamily ?? $fonts.ph} text={page.icon ?? ''} verticalAlignment="middle" visibility={!back && page.icon ? 'visible' : 'collapse'} />
            <stacklayout col={1} verticalAlignment="middle">
                <label class="ui-menu-title" lineBreak="end" maxLines={1} text={page.title} />
                <label class="ui-menu-subtitle" lineBreak="end" maxLines={1} text={page.subtitle ?? ''} visibility={page.subtitle ? 'visible' : 'collapse'} />
            </stacklayout>
        </gridlayout>
        {#if layout.big.length}
            <gridlayout class="ui-menu-hairline" />
            <QuickToggles class="ui-menu-big" fixedColumns={3} toggles={bigTiles} />
        {/if}
        <scrollview height={listHeight}>
            <stacklayout>
                {#each layout.groups as group, groupIndex}
                    {#if groupIndex > 0}
                        <gridlayout class="ui-menu-hairline" />
                    {/if}
                    {#each group as action (action.id)}
                        <gridlayout accessibilityLabel={action.name} class={classes('ui-menu-row', action.danger && 'danger')} columns="auto,*,auto" on:tap={() => onPick(action)}>
                            <label class="ui-menu-row-icon" fontFamily={action.iconFontFamily ?? $fonts.ph} text={action.icon ?? ''} />
                            <label class="ui-menu-row-title" col={1} lineBreak="end" maxLines={1} text={action.name} />
                            <label
                                class={classes('ui-menu-row-trail', action.checked && 'check')}
                                col={2}
                                fontFamily={$fonts.ph}
                                text={action.page ? 'ph-caret-right' : action.checked ? 'ph-check' : ''}
                            />
                        </gridlayout>
                    {/each}
                {/each}
            </stacklayout>
        </scrollview>
    </stacklayout>
</gesturerootview>
