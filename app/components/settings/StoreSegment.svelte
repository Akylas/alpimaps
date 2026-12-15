<script lang="ts">
    import type { Writable } from 'svelte/store';
    import { classes } from '~/components/ui/classes';
    import Segmented from '~/components/ui/Segmented.svelte';

    export let title: string;
    export let description: string = null;
    export let store: Writable<string> & { reset?: () => void };
    export let options: { value: string; title: string }[];
    let className: string = null;
    export { className as class };
</script>

<gridlayout class={classes('ui-srow', className)} rows="auto,auto,auto" {...$$restProps} on:longPress={() => store.reset?.()}>
    <label class="ui-srow-title" text={title} />
    {#if description}
        <label class="ui-srow-description" row={1} text={description} textWrap={true} />
    {/if}
    <Segmented marginTop={8} onChange={(value) => store.set(`${value}`)} {options} row={2} value={$store} />
</gridlayout>
