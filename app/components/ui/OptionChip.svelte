<script lang="ts">
    // A setting of a route as a chip (the directions panel): its glyph and short name, and under them a meter of how far it is turned,
    // so the value is never only a colour (UX rules 2 and 4). A chip with no `level` is a plain on/off one. Tap changes it, a hold sets
    // its exact value: the meter is the permanent cue of the hold. `on` is a fill and a bold label, with a check on Android. It is the platform's
    // button (iOS 26 glass, Android Material): the chip is empty, its label and meter over it, which take no touch.
    import { isGlass } from '~/helpers/theme';
    import { fonts } from '~/variables';
    import { classes, selectedCheck } from './classes';
    import Progress from './Progress.svelte';

    export let label: string;
    export let icon: string = null;
    /** 0 to 1: the meter under the label, none when null */
    export let level: number = null;
    export let on = false;
    export let onTap: (event: unknown) => void = null;
    export let onLongPress: (event: unknown) => void = null;
    let className: string = null;
    export { className as class };

</script>

{#if __ANDROID__ || (__IOS__ && isGlass)}
    <!-- the platform's button (iOS 26: the glass one), empty, and over it the label and the meter, which take no touch (as the quick toggles' tiles) -->
    <gridlayout {...$$restProps}>
        {#key on}
            <mdbutton class={classes('ui-optionchip', on && 'on', className)} variant={__IOS__ ? 'glass' : on ? 'flat' : 'outline'} on:tap={(event) => onTap?.(event)} on:longPress={(event) => onLongPress?.(event)} />
        {/key}
        <gridlayout class="ui-optionchip-content" isUserInteractionEnabled={false}>
            <label class={classes('ui-optionchip-label', on && 'on')} lineBreak="end" maxLines={1} marginBottom={level === null ? 0 : 8} verticalAlignment="middle">
                <span fontFamily={$fonts.ph} text={selectedCheck(on)} />
                <span fontFamily={$fonts.ph} text={icon ? icon + ' ' : ''} />
                <span text={label} />
            </label>
{#if __ANDROID__}
                <!-- the native indicator measures taller than the 3 it draws, which pushed the label up: a track and its fill are what the design has -->
                <gridlayout class="ui-optionchip-meter" columns={`${Math.max(level ?? 0, 0.001)}*,${Math.max(1 - (level ?? 0), 0.001)}*`} verticalAlignment="bottom" visibility={level === null ? 'collapse' : 'visible'}>
                    <gridlayout class={classes('ui-optionchip-meter-fill', on && 'on')} />
                </gridlayout>
            {:else}
                            <Progress class={classes('ui-progress ui-optionchip-meter', on && 'on')} value={Math.round((level ?? 0) * 100)} verticalAlignment="bottom" visibility={level === null ? 'collapse' : 'visible'} wavy={false} />
            {/if}
        </gridlayout>
    </gridlayout>
{:else}
    <gridlayout class={classes('ui-optionchip', on && 'on', className)} rows="*,auto" {...$$restProps} on:tap={(event) => onTap?.(event)} on:longPress={(event) => onLongPress?.(event)}>
        <label class="ui-optionchip-label" lineBreak="end" maxLines={1} verticalAlignment="middle">
            <span fontFamily={$fonts.ph} text={selectedCheck(on)} />
            <span fontFamily={$fonts.ph} text={icon ? icon + ' ' : ''} />
            <span text={label} />
        </label>
        <Progress class="ui-progress ui-optionchip-meter" row={1} value={Math.round((level ?? 0) * 100)} visibility={level === null ? 'collapse' : 'visible'} wavy={false} />
    </gridlayout>
{/if}
