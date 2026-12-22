<script lang="ts">
    // A card of the info page of a place: its glyph, its title, what it holds as chips (the open state, the ways to reach it) and, when it
    // has more to say, a caret that opens its rows (the default slot). The chips act by themselves, so they sit beside the tapped header, not in it.
    import { AccessibilityRole } from '@nativescript/core';
    import { fonts } from '~/variables';
    import Chip from '~/components/ui/Chip.svelte';
    import type { IItem } from '~/models/Item';
    import OpenStateChip from './OpenStateChip.svelte';

    export let icon: string;
    export let title: string;
    /** a line under the title, for a card that says something plain (the hours we cannot read) */
    export let subtitle: string = null;
    export let chips: { label: string; icon?: string; onTap?: () => void; onLongPress?: () => void }[] = [];
    /** the place whose open state is the first chip */
    export let hoursItem: IItem = null;
    export let expandable = false;
    export let expanded = false;
    export let onToggle: () => void = null;

    function toggle() {
        if (expandable) {
            onToggle?.();
        }
    }
</script>

<stacklayout class="item-card" {...$$restProps}>
    <!-- the glyph and the caret are centred on the whole header, the title and the chips -->
    <gridlayout class="item-card-head" columns="auto,*,auto" rows="auto,auto">
        <label class="item-card-icon" accessibilityLabel={title} accessibilityRole={AccessibilityRole.Button} fontFamily={$fonts.ph} rowSpan={2} text={icon} on:tap={toggle} />
        <stacklayout class="item-card-tap" col={1} verticalAlignment="middle" on:tap={toggle}>
            <label class="item-card-title" text={title} />
            <label class="item-card-subtitle" text={subtitle ?? ''} visibility={subtitle ? 'visible' : 'collapse'} />
        </stacklayout>
        <wraplayout class="item-card-chips" col={1} row={1} visibility={chips.length || hoursItem ? 'visible' : 'collapse'}>
            {#if hoursItem}
                <OpenStateChip checkable={false} item={hoursItem} margin="0 6 6 0" />
            {/if}
            {#each chips as chip}
                <Chip compact icon={chip.icon} label={chip.label} onLongPress={chip.onLongPress} onTap={chip.onTap} />
            {/each}
        </wraplayout>
        <label class="item-card-caret" col={2} fontFamily={$fonts.ph} rowSpan={2} text={expanded ? 'ph-caret-up' : 'ph-caret-down'} visibility={expandable ? 'visible' : 'collapse'} on:tap={toggle} />
    </gridlayout>
    {#if expanded}
        <slot />
    {/if}
</stacklayout>
