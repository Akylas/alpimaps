<script lang="ts">
    // The recent searches, under the field while nothing is typed: a label with the button that clears them, over one card of rows.
    import { createEventDispatcher } from '@shared/utils/svelte/ui';
    import { lc } from '~/helpers/locale';
    import type { SearchHistoryItem } from '~/stores/historyStore';
    import Button from '~/components/ui/Button.svelte';
    import { rowPosition } from '~/components/ui/classes';
    import SearchRow from '~/components/search/SearchRow.svelte';

    const dispatch = createEventDispatcher();
    export let items: SearchHistoryItem[];
</script>

<stacklayout {...$$restProps}>
    <gridlayout columns="*,auto" padding="0 12 0 0">
        <label class="ui-section-label" text={lc('search_history')} verticalAlignment="bottom" />
        <Button col={1} kind="text" label={lc('clear_history')} marginTop={6} size="small" verticalAlignment="top" onTap={() => dispatch('clear')} />
    </gridlayout>
    <!-- not keyed: svelte-native cannot move a view inside its parent, and adding to the history reorders the rows -->
    {#each items as item, index}
        <SearchRow
            actionIcon="ph-dots-three-vertical"
            carded={true}
            {item}
            position={rowPosition(index, items.length)}
            onAction={(payload) => dispatch('menu', payload)}
            onTap={() => dispatch('tap', item)}
        />
    {/each}
</stacklayout>
