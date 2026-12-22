<script lang="ts">
    // A place of the search, a row of a list (UX rule 16): its icon, its name, what it is and where, and how far. `actionIcon` adds the button of its menu.
    import { AccessibilityRole } from '@nativescript/core';
    import { formatDistance } from '~/helpers/formatter';
    import { lc } from '~/helpers/locale';
    import { fonts } from '~/variables';
    import Row from '~/components/ui/Row.svelte';
    import type { RowPosition } from '~/components/ui/classes';

    export let item: { title?: string; subtitle?: string; distance?: number; categoryLabel?: string; style: { color?: string; icon: string } };
    /** the glyph of the button of the menu, no button without it */
    export let actionIcon: string = null;
    export let position: RowPosition = 'middle';
    /** the row draws its part of the card of the list */
    export let carded = false;
    export let onTap: (item) => void = null;
    export let onAction: (payload: { item; event }) => void = null;

    $: subtitle = [item.categoryLabel, item.subtitle].filter((part) => !!part).join(' · ');
</script>

<Row {carded} icon={item.style.icon} iconFontFamily="osm" {position} {subtitle} title={item.title} {...$$restProps} on:tap={() => onTap?.(item)}>
    <label class="search-row-distance" text={item.distance ? formatDistance(item.distance) : ''} visibility={item.distance ? 'visible' : 'collapse'} />
    <label
        class="search-row-action"
        accessibilityLabel={lc('more')}
        accessibilityRole={AccessibilityRole.Button}
        fontFamily={$fonts.ph}
        text={actionIcon ?? ''}
        visibility={actionIcon ? 'visible' : 'collapse'}
        on:tap={(event) => onAction?.({ item, event })}
    />
</Row>
