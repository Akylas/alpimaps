<script lang="ts">
    // The quick switches of a group of options that each hold a store: the tiles follow their stores, a tap flips one.
    import { type Readable, type Writable, derived } from 'svelte/store';
    import QuickToggles from './QuickToggles.svelte';

    export let options: { key: string; icon?: string; title: string; store: Writable<boolean>; onLongPress?: (event) => unknown }[];
    let className: string = null;
    export { className as class };

    let toggles: Readable<{ id: string; icon: string; title: string; on: boolean; onToggle: () => void; onLongPress?: (event) => void }[]>;
    $: toggles = derived(
        options.map((option) => option.store),
        (values: boolean[]) =>
            options.map((option, index) => ({
                id: option.key,
                icon: option.icon ?? '',
                title: option.title,
                on: !!values[index],
                onToggle: () => option.store.set(!values[index]),
                onLongPress: option.onLongPress ? (event) => option.onLongPress(event) : undefined
            }))
    );
</script>

<QuickToggles class={className} toggles={$toggles} {...$$restProps} />
