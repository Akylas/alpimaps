<script lang="ts">
    // A switch setting of a sheet: the title (an info glyph after it opens the explanation), what it does, the system's switch at the end.
    // `rowTap`: a tap anywhere on the row turns it, and the switch only shows the state (the native one would toggle twice).
    import type { Readable, Writable } from 'svelte/store';
    import { classes } from '~/components/ui/classes';
    import { lc } from '~/helpers/locale';
    import { fonts } from '~/variables';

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

    function toggle() {
        if (rowTap) {
            store.set(!$store);
        }
    }

    // the title is the info button when there is one, else part of the row
    function handleTitleTap() {
        if (onInfo) {
            onInfo();
        } else {
            toggle();
        }
    }
</script>

<gridlayout class={classes('ui-srow', className)} columns="auto,*,auto" {...$$restProps} on:longPress={() => store.reset?.()} on:tap={toggle}>
    <label class="ui-row-icon" fontFamily={$fonts.ph} text={icon ?? ''} verticalAlignment="middle" visibility={icon ? 'visible' : 'collapse'} />
    <stacklayout col={1} verticalAlignment="middle">
        <label class="ui-srow-title" on:longPress={() => store.reset?.()} on:tap={handleTitleTap}>
            <span text={title} />
            <span class="ui-srow-info" fontFamily={$fonts.ph} text={onInfo ? ' ph-info' : ''} />
        </label>
        <label class="ui-srow-description" text={caption ?? ''} textWrap={true} visibility={caption ? 'visible' : 'collapse'} />
        <label class="ui-srow-description" text={description ?? ''} textWrap={true} visibility={description ? 'visible' : 'collapse'} />
    </stacklayout>
    <switch checked={!!$store} col={2} isUserInteractionEnabled={!rowTap} marginLeft={10} verticalAlignment="center" on:checkedChange={(event) => store.set(event['value'])} />
</gridlayout>
