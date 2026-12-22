<script lang="ts">
    // a choice over a store, for its callers: icons make it the choice bar (travel mode), plain titles the segmented control
    import type { Writable } from 'svelte/store';
    import ChoiceBar from '~/components/ui/ChoiceBar.svelte';
    import Segmented from '~/components/ui/Segmented.svelte';

    export let options: { value: string | number; title: string; icon?: string; image?: string }[];
    export let store: Writable<string | number>;

    $: withIcons = options.every((option) => option.icon);
</script>

{#if withIcons}
    <ChoiceBar onChange={(value) => store.set(value)} options={options.map((option) => ({ ...option, icon: option.icon ?? '' }))} value={$store} {...$$restProps} />
{:else}
    <Segmented onChange={(value) => store.set(value)} {options} value={$store} {...$$restProps} />
{/if}
