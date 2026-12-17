<script lang="ts">
    // The quick switches of a settings sheet: tiles with the icon above one word, up to four in a row, more wrapping into
    // balanced rows. They act on every tab and apply at once. A value and a callback each: the caller owns the state.
    import { isGlass } from '~/helpers/theme';
    import { colors, fonts } from '~/variables';
    import { classes } from './classes';
    import { toggleLayout } from './toggleLayout';

    export let toggles: { id: string; icon: string; title: string; on: boolean; onToggle: () => void; onLongPress?: () => void }[];
    /** a small tile with the title beside the icon, as in the settings sheet of the design */
    export let compact = false;
    /** rows of this many tiles instead of balanced rows: a short last row keeps the width of the others */
    export let fixedColumns = 0;
    let className: string = null;
    export { className as class };

    $: ({ rows, columns } = toggleLayout(toggles.length, compact ? 3 : 4, fixedColumns));
</script>

<gridlayout class={classes('ui-qtoggles', compact && 'compact', className)} columns={Array(columns).fill('*').join(',')} rows={Array(rows).fill('auto').join(',')} {...$$restProps}>
    {#each toggles as toggle, index (toggle.id)}
        {#if isGlass}
            <!-- iOS 26: the glass button of the system, which reacts to the touch; its fill is the css background, tinted when on -->
            <mdbutton
                class={classes('ui-qtile', toggle.on && 'on')}
                col={index % columns}
                color={toggle.on ? $colors.colorPrimary : $colors.colorOnSurface}
                row={Math.floor(index / columns)}
                variant="glass"
                on:tap={() => toggle.onToggle()}
                on:longPress={() => toggle.onLongPress?.()}>
                <span fontFamily={$fonts.ph} fontSize={compact ? 20 : 24} text={toggle.icon} />
                <span fontSize={compact ? 14 : 11} fontWeight={toggle.on ? 'bold' : 'normal'} text={(compact ? '  ' : '\n') + toggle.title} />
            </mdbutton>
        {:else}
            <gridlayout class={classes('ui-qtile', toggle.on && 'on')} col={index % columns} row={Math.floor(index / columns)} rows={compact ? '*' : '*,auto'} on:tap={() => toggle.onToggle()} on:longPress={() => toggle.onLongPress?.()}>
                {#if compact}
                    <stacklayout horizontalAlignment="center" orientation="horizontal" verticalAlignment="middle">
                        <label class={classes('ui-qtile-line', toggle.on && 'on')} fontFamily={$fonts.ph} fontSize={20} marginRight={8} text={toggle.icon} verticalAlignment="middle" />
                        <label class={classes('ui-qtile-line', toggle.on && 'on')} lineBreak="end" maxLines={1} text={toggle.title} verticalAlignment="middle" />
                    </stacklayout>
                {:else}
                    <label class={classes('ui-qtile-icon', toggle.on && 'on')} fontFamily={$fonts.ph} horizontalAlignment="center" text={toggle.icon} verticalAlignment="top" />
                    <label class={classes('ui-qtile-title', toggle.on && 'on')} horizontalAlignment="center" lineBreak="end" maxLines={1} row={1} text={toggle.title} />
                {/if}
            </gridlayout>
        {/if}
    {/each}
</gridlayout>
