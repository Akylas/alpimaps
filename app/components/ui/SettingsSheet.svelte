<script lang="ts">
    // The docked sheet for the settings that belong to a view (COMPONENTS.md "Tabbed settings sheet"): peak finder, map options,
    // 3D terrain. Top to bottom: an optional header, icon tabs, optional quick switches, then the default slot, which holds the
    // sections (a collectionview, so the rows are not all built while the sheet opens). The tabs and switches stay pinned.
    // Without a `title` the sheet has no header: the screen under it already says what it is, and a 6 spacer sits under the handle.
    // The handle itself is the host's (the native sheet on Android, the system sheet on iOS). iOS 26: open it with
    // `showSettingsSheet` (`ui/sheetOptions`) so the system sheet is glass, and this view paints nothing behind the content.
    import { isGlass } from '~/helpers/theme';
    import { fonts, screenHeightDips } from '~/variables';
    import { bottomSafeInset } from './metrics';
    import { classes } from './classes';
    import QuickToggles from './QuickToggles.svelte';
    import TabStrip from './TabStrip.svelte';

    export let title: string = null;
    export let subtitle: string = null;
    /** the icon of the header: a Phosphor glyph */
    export let icon: string = null;
    /** with a header, the close button */
    export let onClose: () => void = null;
    export let tabs: { id: string; title: string; icon: string }[] = null;
    export let selected: string = null;
    export let onSelect: (id: string) => void = null;
    export let toggles: { id: string; icon: string; title: string; on: boolean; onToggle: () => void; onLongPress?: () => void }[] = null;
    /** a part of the screen height */
    export let heightRatio = 0.4;
</script>

<!-- the gesturerootview lets a slider drag reach the slider instead of the sheet's pan gesture -->
<gesturerootview class={classes('bottomsheet', 'ui-settings-sheet', isGlass && 'glass')} height={Math.round(screenHeightDips * heightRatio)} rows="auto,auto,auto,*" {...$$restProps}>
    {#if title}
        <gridlayout class="ui-sheet-header" columns="auto,*,auto">
            <label class="ui-sheet-header-icon" fontFamily={$fonts.ph} text={icon ?? ''} visibility={icon ? 'visible' : 'collapse'} />
            <stacklayout col={1} verticalAlignment="middle">
                <label class="ui-sheet-header-title" lineBreak="end" maxLines={1} text={title} />
                <label class="ui-sheet-header-subtitle" lineBreak="end" maxLines={1} text={subtitle ?? ''} visibility={subtitle ? 'visible' : 'collapse'} />
            </stacklayout>
            <label class="ui-iconbtn" col={2} fontFamily={$fonts.ph} text="ph-x" visibility={onClose ? 'visible' : 'collapse'} on:tap={() => onClose?.()} />
        </gridlayout>
    {:else}
        <absolutelayout class="ui-sheet-spacer" />
    {/if}
    {#if tabs?.length}
        <TabStrip class="ui-sheet-part" row={1} {onSelect} {selected} {tabs} />
    {/if}
    {#if toggles?.length}
        <QuickToggles class="ui-sheet-part" row={2} {toggles} />
    {/if}
    <!-- iOS: the list reaches under the home indicator -->
    <gridlayout marginBottom={-bottomSafeInset()} row={3}>
        <slot />
    </gridlayout>
</gesturerootview>
