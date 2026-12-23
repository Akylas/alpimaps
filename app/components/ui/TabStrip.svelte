<script lang="ts">
    // The icon tabs of a settings sheet (COMPONENTS.md): four or five panels, equal width, the icon over a label, the selected
    // one filled. It only says which panel is shown; the caller swaps the content. Pinned: the sections scroll under it.
    // On Android a tab is the Material button, empty, with its icon and title over it.
    import { fonts } from '~/variables';
    import { classes } from './classes';

    /** `activeIcon`: the filled glyph of the chosen tab (`phf-…`) */
    export let tabs: { id: string; title: string; icon: string; activeIcon?: string }[];
    export let selected: string;
    export let onSelect: (id: string) => void = null;
    let className: string = null;
    export { className as class };
</script>

<gridlayout class={classes('ui-tabs', className)} columns={tabs.map(() => '*').join(',')} {...$$restProps}>
    {#each tabs as tab, index (tab.id)}
        {#if __ANDROID__}
            <!-- the Material button, empty (ripple, accessibility), and over it the icon and the title, which take no touch -->
            <mdbutton class={classes('ui-tab', tab.id === selected && 'active')} accessibilityLabel={tab.title} col={index} variant="text" on:tap={() => onSelect?.(tab.id)} />
            <gridlayout class="ui-tab-content" col={index} isUserInteractionEnabled={false} rows="auto,auto">
                <label
                    class={classes('ui-tab-icon', tab.id === selected && 'active')}
                    fontFamily={tab.id === selected && tab.activeIcon ? $fonts.phf : $fonts.ph}
                    horizontalAlignment="center"
                    text={tab.id === selected && tab.activeIcon ? tab.activeIcon : tab.icon} />
                <label class={classes('ui-tab-title', tab.id === selected && 'active')} horizontalAlignment="center" lineBreak="end" maxLines={1} row={1} text={tab.title} />
            </gridlayout>
        {:else}
            <gridlayout class={classes('ui-tab', tab.id === selected && 'active')} col={index} rows="auto,auto" on:tap={() => onSelect?.(tab.id)}>
                <label
                    class="ui-tab-icon"
                    fontFamily={tab.id === selected && tab.activeIcon ? $fonts.phf : $fonts.ph}
                    horizontalAlignment="center"
                    text={tab.id === selected && tab.activeIcon ? tab.activeIcon : tab.icon} />
                <label class="ui-tab-title" horizontalAlignment="center" lineBreak="end" maxLines={1} row={1} text={tab.title} />
            </gridlayout>
        {/if}
    {/each}
</gridlayout>
