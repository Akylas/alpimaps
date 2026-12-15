<script lang="ts">
    // a segmented control over a store: the design's `Segmented`, kept for its callers
    import type { Writable } from 'svelte/store';
    import Segmented from '~/components/ui/Segmented.svelte';
    import { fonts } from '~/variables';

    export let options: { value: string | number; title: string; icon?: string }[];
    export let store: Writable<string | number>;
</script>

<Segmented onChange={(value) => store.set(value)} {options} value={$store} {...$$restProps} />
