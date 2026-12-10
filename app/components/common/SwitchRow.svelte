<script lang="ts">
    // a switch row: title, a caption when the option is left to the style, a tap anywhere toggles it.
    // The native switch only shows the state: with its own touches the row would toggle twice
    import type { Readable, Writable } from 'svelte/store';
    import CardRow from '~/components/common/CardRow.svelte';
    import { lc } from '~/helpers/locale';
    import { colors } from '~/variables';

    export let title: string;
    export let store: Writable<boolean> & { reset?: () => void };
    /** An option left to the style gets a caption saying where it stands, and a long press resets it. */
    export let styleOwned = false;
    export let overridden: Readable<boolean> = null;

    let { colorOnSurface, colorOnSurfaceVariant } = $colors;
    $: ({ colorOnSurface, colorOnSurfaceVariant } = $colors);

    $: caption = styleOwned ? lc($overridden ? 'style_option_overridden' : 'style_option_default') : null;
</script>

<CardRow {...$$restProps} on:tap={() => store.set(!$store)} on:longPress={() => store.reset?.()}>
    <label col={1} color={colorOnSurface} paddingBottom={8} paddingTop={8} textWrap={true} verticalTextAlignment="center">
        <span fontSize={16} text={title} />
        <span color={colorOnSurfaceVariant} fontSize={13} text={caption ? '\n' + caption : ''} />
    </label>
    <switch checked={!!$store} col={3} isUserInteractionEnabled={false} verticalAlignment="center" />
</CardRow>
