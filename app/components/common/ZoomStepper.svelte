<script lang="ts">
    // a zoom threshold as `-  value  +`: -1 is unset (the style's own), a tap on the value goes back to it
    import type { Writable } from 'svelte/store';
    import { lc } from '~/helpers/locale';
    import { isEInk } from '~/helpers/theme';
    import { colors } from '~/variables';

    export let store: Writable<number>;
    export let min = 0;
    export let max = 24;
    // where the first tap on + or - starts from
    export let start = 12;

    let { colorOnSurface, colorOnSurfaceVariant, colorOutline, colorPrimary } = $colors;
    $: ({ colorOnSurface, colorOnSurfaceVariant, colorOutline, colorPrimary } = $colors);

    $: unset = $store == null || $store === -1;
    function step(delta: number) {
        store.set(unset ? start : Math.max(min, Math.min(max, $store + delta)));
    }
</script>

<gridlayout borderColor={isEInk ? colorOnSurface : colorOutline} borderRadius={10} borderWidth={1} columns="40,56,40" height={36} verticalAlignment="middle" {...$$restProps}>
    <label color={colorOnSurface} fontSize={20} rippleColor={colorPrimary} text="−" textAlignment="center" verticalTextAlignment="center" on:tap={() => step(-1)} />
    <label
        col={1}
        color={unset ? colorOnSurfaceVariant : colorOnSurface}
        fontSize={unset ? 12 : 15}
        fontWeight={unset ? 'normal' : 'bold'}
        maxLines={1}
        text={unset ? lc('notset') : String($store)}
        textAlignment="center"
        verticalTextAlignment="center"
        on:tap={() => store.set(-1)} />
    <label col={2} color={colorOnSurface} fontSize={20} rippleColor={colorPrimary} text="+" textAlignment="center" verticalTextAlignment="center" on:tap={() => step(1)} />
</gridlayout>
