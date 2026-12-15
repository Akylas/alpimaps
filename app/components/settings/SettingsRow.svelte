<script lang="ts">
    // The shared settings page draws its rows with a component that takes the props of the shared `ListItemAutoSize`: this is
    // the row of the design in its place. A row that shows a current value has it in `rightValue` (or `asValue`: its
    // description is the value), one that opens a page has `options`, a `page` or a `chevron`.
    import { createEventDispatcher } from '@shared/utils/svelte/ui';
    import type { ListItem } from '~/components/common/ListItem';
    import Row from '~/components/ui/Row.svelte';
    import { fonts } from '~/variables';

    export let item: ListItem;
    /** a glyph in the shared row: here it only says the row opens a page */
    export let chevron: string = null;

    const dispatch = createEventDispatcher();

    // the shared row lays itself out in a canvas: what it takes for that (`columns`, `mainCol`, `showBottomLine`) means nothing here
    const SHARED_ROW_PROPS = ['columns', 'mainCol', 'showBottomLine'];
    $: rowProps = Object.fromEntries(Object.entries($$restProps).filter(([key]) => !SHARED_ROW_PROPS.includes(key)));

    $: rightValue = typeof item.rightValue === 'function' ? item.rightValue() : item.rightValue;
    $: value = item.asValue ? item.subtitle : rightValue;
    $: subtitle = item.asValue ? null : item.subtitle;
    $: opensPage = !!chevron || !!item.asValue || !!item.options || !!item.page;
</script>

<Row
    carded
    chevron={opensPage}
    icon={item.icon}
    iconFontFamily={$fonts.mdi}
    onLongPress={(event) => dispatch('longPress', event)}
    onTap={(event) => dispatch('tap', event)}
    position={item.position}
    {subtitle}
    title={item.title || item.name}
    {value}
    {...rowProps}>
    <slot />
</Row>
