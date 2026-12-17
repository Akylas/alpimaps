<script lang="ts">
    // A setting of a route as a chip (the directions panel): its glyph and short name, and under them a meter of how far it is turned,
    // so the value is never only a colour (UX rules 2 and 4). A chip with no `level` is a plain on/off one. Tap changes it, a hold sets
    // its exact value: the meter is the permanent cue of the hold. `on` is a fill and a bold label, with a check on Android.
    import { fonts } from '~/variables';
    import { classes } from './classes';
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

<gridlayout class={classes('ui-optionchip', on && 'on', className)} rows="*,auto" {...$$restProps} on:tap={(event) => onTap?.(event)} on:longPress={(event) => onLongPress?.(event)}>
    <label class="ui-optionchip-label" lineBreak="end" maxLines={1} verticalAlignment="middle">
        <span fontFamily={$fonts.ph} text={on && __ANDROID__ ? 'ph-check ' : ''} />
        <span fontFamily={$fonts.ph} text={icon ? icon + ' ' : ''} />
        <span text={label} />
    </label>
    <Progress class="ui-progress ui-optionchip-meter" row={1} value={Math.round((level ?? 0) * 100)} visibility={level === null ? 'collapse' : 'visible'} wavy={false} />
</gridlayout>
