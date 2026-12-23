<script lang="ts">
    // The quick switches of a settings sheet: tiles with the icon above one word, up to four in a row, more wrapping into
    // balanced rows. They act on every tab and apply at once. A value and a callback each: the caller owns the state.
    // A compact tile with a long press carries the tune glyph (UX rule 3). A tile is the platform's button (iOS 26: the glass `mdbutton`,
    // Android: the Material one, flat: ripple, shape morph, and a tap through the gesture handler like the other buttons).
    import { isGlass } from '~/helpers/theme';
    import { colors, fonts } from '~/variables';
    import { classes } from './classes';
    import { toggleLayout } from './toggleLayout';

    export let toggles: { id: string; icon: string; title: string; on: boolean; prominent?: boolean; onToggle: () => void; onLongPress?: (event) => void }[];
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
        {#if compact}
            <!-- the tile (iOS 26: the glass button of the system, which reacts to the touch) and, over it, its content: the glyph and the title
                 centred on the height, the title wrapping on two lines, the tune glyph staying on the first one -->
            {#if (__IOS__ && isGlass) || __ANDROID__}
                <mdbutton
                    class={classes('ui-qtile', toggle.on && 'on')}
                    col={index % columns}
                    row={Math.floor(index / columns)}
                    variant={__ANDROID__ ? 'flat' : 'glass'}
                    on:tap={() => toggle.onToggle()}
                    on:longPress={(event) => toggle.onLongPress?.(event)}
                />
            {:else}
                <gridlayout class={classes('ui-qtile', toggle.on && 'on')} col={index % columns} row={Math.floor(index / columns)} on:tap={() => toggle.onToggle()} on:longPress={(event) => toggle.onLongPress?.(event)} />
            {/if}
            <gridlayout class="ui-qtile-content" col={index % columns} columns="auto,*" isUserInteractionEnabled={false} row={Math.floor(index / columns)} verticalAlignment="middle">
                <label class={classes('ui-qtile-line', toggle.on && 'on')} fontFamily={$fonts.ph} fontSize={18} marginLeft={10} marginTop={4} text={toggle.icon} verticalAlignment="middle" />
                <gridlayout col={1} columns="*,auto" marginBottom={4} marginLeft={4} marginRight={toggle.onLongPress ? 6 : 10} marginTop={4} verticalAlignment="middle">
                    <label class={classes('ui-qtile-line', toggle.on && 'on')} lineBreak="end" maxLines={2} text={toggle.title} />
                    {#if toggle.onLongPress}
                        <label class={classes('ui-qtile-line', toggle.on && 'on')} col={1} fontFamily={$fonts.ph} fontSize={14} marginLeft={2} marginTop={2} text="ph-sliders-horizontal" verticalAlignment="top" />
                    {/if}
                </gridlayout>
            </gridlayout>
        {:else if __IOS__ && isGlass}
            <!-- iOS 26: the glass button of the system, which reacts to the touch; its fill is the css background, tinted when on -->
            <mdbutton
                class={classes('ui-qtile', toggle.on && 'on', toggle.prominent && 'prominent')}
                col={index % columns}
                color={toggle.prominent ? $colors.colorOnPrimary : toggle.on ? $colors.colorPrimary : $colors.colorOnSurface}
                row={Math.floor(index / columns)}
                textAlignment="center"
                variant="glass"
                on:tap={() => toggle.onToggle()}
                on:longPress={(event) => toggle.onLongPress?.(event)}
            >
                <span fontFamily={$fonts.ph} fontSize={24} text={toggle.icon} />
                <span fontSize={11} fontWeight={toggle.on ? 'bold' : 'normal'} text={'\n' + toggle.title} />
            </mdbutton>
        {:else if __ANDROID__}
            <mdbutton
                class={classes('ui-qtile', toggle.on && 'on', toggle.prominent && 'prominent')}
                col={index % columns}
                row={Math.floor(index / columns)}
                variant="flat"
                on:tap={() => toggle.onToggle()}
                on:longPress={(event) => toggle.onLongPress?.(event)}
            />
            <gridlayout class="ui-qtile-content" col={index % columns} height={56} isUserInteractionEnabled={false} row={Math.floor(index / columns)} rows="*,auto" verticalAlignment="top">
                <label class={classes('ui-qtile-icon', (toggle.on || toggle.prominent) && 'on')} fontFamily={$fonts.ph} horizontalAlignment="center" text={toggle.icon} verticalAlignment="top" />
                <label class={classes('ui-qtile-title', (toggle.on || toggle.prominent) && 'on')} horizontalAlignment="center" lineBreak="end" maxLines={1} row={1} text={toggle.title} />
            </gridlayout>
        {:else}
            <gridlayout class={classes('ui-qtile', toggle.on && 'on', toggle.prominent && 'prominent')} col={index % columns} row={Math.floor(index / columns)} rows="*,auto" on:tap={() => toggle.onToggle()} on:longPress={(event) => toggle.onLongPress?.(event)}>
                <label class={classes('ui-qtile-icon', (toggle.on || toggle.prominent) && 'on')} fontFamily={$fonts.ph} horizontalAlignment="center" text={toggle.icon} verticalAlignment="top" />
                <label class={classes('ui-qtile-title', (toggle.on || toggle.prominent) && 'on')} horizontalAlignment="center" lineBreak="end" maxLines={1} row={1} text={toggle.title} />
            </gridlayout>
        {/if}
    {/each}
</gridlayout>
