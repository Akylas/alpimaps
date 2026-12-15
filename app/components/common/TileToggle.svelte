<script lang="ts">
    // a compact on/off tile: icon and one line label, one view. A label rather than an mdbutton, as Pill: inside a
    // sheet, the sheet's pan gesture swallows a native button's touches. The margin keeps the ink inside the outline.
    // Without an option the tile collapses: a list template keeps the same views from one item to the next
    import type { Writable } from 'svelte/store';
    import { fonts } from '~/variables';

    export let option: { icon?: string; title: string; store: Writable<boolean>; onLongPress?: (event) => unknown } = null;

    let store: Writable<boolean> = null;
    // eslint-disable-next-line svelte/require-store-reactive-access
    $: store = option?.store ?? null;
    $: selected = !!$store;
</script>

<label
    class={selected ? 'ui-tile selected' : 'ui-tile'}
    lineBreak="end"
    maxLines={1}
    visibility={option ? 'visible' : 'collapse'}
    {...$$restProps}
    on:tap={() => store?.set(!selected)}
    on:longPress={(event) => option?.onLongPress?.(event)}>
    <!-- always the same spans: a formatted string whose children come and go breaks the update -->
    <span fontFamily={$fonts.mdi} fontSize={16} text={option?.icon ?? ''} />
    <span text={' ' + (option?.title ?? '')} />
</label>
