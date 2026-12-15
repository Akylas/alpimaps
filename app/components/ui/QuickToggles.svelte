<script lang="ts">
    // The quick switches of a settings sheet: tiles with the icon above one word, up to four in a row, more wrapping into
    // balanced rows. They act on every tab and apply at once. A value and a callback each: the caller owns the state.
    import { fonts } from '~/variables';
    import { classes } from './classes';
    import { toggleLayout } from './toggleLayout';

    export let toggles: { id: string; icon: string; title: string; on: boolean; onToggle: () => void; onLongPress?: () => void }[];
    let className: string = null;
    export { className as class };

    $: ({ rows, columns } = toggleLayout(toggles.length));
</script>

<gridlayout class={classes('ui-qtoggles', className)} columns={Array(columns).fill('*').join(',')} rows={Array(rows).fill('auto').join(',')} {...$$restProps}>
    {#each toggles as toggle, index (toggle.id)}
        <gridlayout class={classes('ui-qtile', toggle.on && 'on')} col={index % columns} row={Math.floor(index / columns)} rows="*,auto" on:tap={() => toggle.onToggle()} on:longPress={() => toggle.onLongPress?.()}>
            <label class="ui-qtile-icon" fontFamily={$fonts.ph} horizontalAlignment="center" text={toggle.icon} verticalAlignment="bottom" />
            <label class="ui-qtile-title" horizontalAlignment="center" lineBreak="end" maxLines={1} row={1} text={toggle.title} />
        </gridlayout>
    {/each}
</gridlayout>
