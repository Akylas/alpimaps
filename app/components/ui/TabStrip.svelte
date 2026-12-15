<script lang="ts">
    // Four or five panels of one page, equal width, never scrolling so every tab is in sight: the icon over a label, the
    // selected one underlined. It only says which panel is shown; the caller swaps the content (no swipeable pages).
    import { fonts } from '~/variables';
    import { classes } from './classes';

    export let tabs: { id: string; title: string; icon: string }[];
    export let selected: string;
    export let onSelect: (id: string) => void = null;
    let className: string = null;
    export { className as class };
</script>

<gridlayout class={classes('ui-tabs', className)} columns={tabs.map(() => '*').join(',')} {...$$restProps}>
    {#each tabs as tab, index (tab.id)}
        {@const active = tab.id === selected}
        <!-- the underline is a view of its own: a one-sided border breaks when it changes -->
        <gridlayout class={classes('ui-tab', active && 'active')} col={index} rows="*,auto" on:tap={() => onSelect?.(tab.id)}>
            <label class="ui-tab-label" maxLines={2} textAlignment="center" verticalTextAlignment="center">
                <span fontFamily={$fonts.ph} fontSize={22} text={tab.icon} />
                <span fontSize={12} fontWeight={active ? 'bold' : 'normal'} text={'\n' + tab.title} />
            </label>
            <gridlayout class="ui-tab-underline" row={1} />
        </gridlayout>
    {/each}
</gridlayout>
