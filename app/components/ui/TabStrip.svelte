<script lang="ts">
    // Four or five panels of one page, equal width, never scrolling so every tab is in sight. It only says which panel is
    // shown; the caller swaps the content (no swipeable pages). iOS: a glass capsule like the system tab bar, the selected tab
    // a pill inside it. Android: a connected button group (Material 3 Expressive), the selected tab filled. The icon over a title.
    import { fonts } from '~/variables';
    import { classes } from './classes';
    import Surface from './Surface.svelte';

    export let tabs: { id: string; title: string; icon: string }[];
    export let selected: string;
    export let onSelect: (id: string) => void = null;
    let className: string = null;
    export { className as class };
</script>

<!-- the capsule is the glass (iOS 26) or the container fill; on Android and e-ink it is only the row -->
<Surface class={classes('ui-tabs', className)} kind="floating" shape="capsule" {...$$restProps}>
    <gridlayout columns={tabs.map(() => '*').join(',')}>
        {#each tabs as tab, index (tab.id)}
            <gridlayout
                class={classes('ui-tab', index === 0 && 'first', index === tabs.length - 1 && 'last', tab.id === selected && 'active')}
                col={index}
                on:tap={() => onSelect?.(tab.id)}>
                <stacklayout verticalAlignment="middle">
                    <label class="ui-tab-label" fontFamily={$fonts.ph} fontSize={22} horizontalAlignment="center" text={tab.icon} />
                    <label class="ui-tab-label" fontSize={12} fontWeight={tab.id === selected ? 'bold' : 'normal'} horizontalAlignment="center" marginTop={3} text={tab.title} />
                </stacklayout>
            </gridlayout>
        {/each}
    </gridlayout>
</Surface>
