<script lang="ts">
    import type { Writable } from 'svelte/store';
    import { classes } from '~/components/ui/classes';
    import Segmented from '~/components/ui/Segmented.svelte';
    import { fonts } from '~/variables';

    export let title: string;
    export let description: string = null;
    /** the leading icon: a Phosphor glyph */
    export let icon: string = null;
    /** an info glyph follows the title, which then calls this */
    export let onInfo: () => void = null;
    export let store: Writable<string | number> & { reset?: () => void };
    export let options: { value: string | number; title: string }[];
    let className: string = null;
    export { className as class };
</script>

<gridlayout class={classes('ui-srow', className)} columns="auto,*" rows="auto,auto,auto" {...$$restProps} on:longPress={() => store.reset?.()}>
    <label class="ui-row-icon" fontFamily={$fonts.ph} text={icon ?? ''} visibility={icon ? 'visible' : 'collapse'} />
    <label class="ui-srow-title" col={1} on:longPress={() => store.reset?.()} on:tap={() => onInfo?.()}>
        <span text={title} />
        <span class="ui-srow-info" fontFamily={$fonts.ph} text={onInfo ? ' ph-info' : ''} />
    </label>
    <label class="ui-srow-description" col={1} row={1} text={description ?? ''} textWrap={true} visibility={description ? 'visible' : 'collapse'} />
    <Segmented colSpan={2} marginTop={8} onChange={(value) => store.set(value)} {options} row={2} value={$store} />
</gridlayout>
