<script lang="ts">
    // A switch setting bound to a store: the row (`SettingRow`), with `rowTap` a tap anywhere on it turns the switch.
    import type { Readable, Writable } from 'svelte/store';
    import SettingRow from '~/components/ui/SettingRow.svelte';
    import { lc } from '~/helpers/locale';

    export let title: string;
    export let description: string = null;
    export let store: Writable<boolean> & { reset?: () => void };
    /** the leading icon: a Phosphor glyph */
    export let icon: string = null;
    /** an info glyph follows the title, which then calls this */
    export let onInfo: () => void = null;
    export let rowTap = false;
    /** An option left to the style gets a line saying where it stands, and a long press resets it. */
    export let styleOwned = false;
    export let overridden: Readable<boolean> = null;
    let className: string = null;
    export { className as class };

    $: caption = styleOwned ? lc($overridden ? 'style_option_overridden' : 'style_option_default') : null;
</script>

<SettingRow {caption} checked={!!$store} class={className} {description} {icon} {onInfo} onReset={() => store.reset?.()} onSwitch={(checked) => store.set(checked)} {rowTap} {title} {...$$restProps} />
