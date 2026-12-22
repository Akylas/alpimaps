<script lang="ts">
    import type { Writable } from 'svelte/store';
    import { classes } from '~/components/ui/classes';

    export let title: string;
    export let description: string = null;
    export let store: Writable<boolean> & { reset?: () => void };
    let className: string = null;
    export { className as class };
</script>

<gridlayout class={classes('ui-srow', className)} columns="*,auto" rows="auto,auto" {...$$restProps} on:longPress={() => store.reset?.()}>
    <label class="ui-srow-title" text={title} verticalTextAlignment="center" />
    {#if description}
        <label class="ui-srow-description" col={0} row={1} text={description} textWrap={true} />
    {/if}
    <switch checked={$store} col={1} marginLeft={10} rowSpan={2} verticalAlignment="center" on:checkedChange={(event) => store.set(event['value'])} />
</gridlayout>
