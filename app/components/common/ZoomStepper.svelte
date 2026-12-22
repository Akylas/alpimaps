<script lang="ts">
    // a zoom threshold as `-  value  +`: -1 is unset (the style's own), a tap on the value goes back to it
    import type { Writable } from 'svelte/store';
    import { lc } from '~/helpers/locale';
    import RoundButton from '~/components/ui/RoundButton.svelte';

    export let store: Writable<number>;
    export let min = 0;
    export let max = 24;
    // where the first tap on + or - starts from
    export let start = 12;

    $: unset = $store == null || $store === -1;
    function step(delta: number) {
        store.set(unset ? start : Math.max(min, Math.min(max, $store + delta)));
    }
</script>

<stacklayout orientation="horizontal" verticalAlignment="middle" {...$$restProps}>
    <RoundButton accessibilityLabel={lc('zoom_out')} allowRepeatTaps={true} icon="ph-minus" onTap={() => step(-1)} size="compact" tonal />
    <label class="ui-stepper-value" text={unset ? lc('notset') : String($store)} on:tap={() => store.set(-1)} />
    <RoundButton accessibilityLabel={lc('zoom_in')} allowRepeatTaps={true} icon="ph-plus" onTap={() => step(1)} size="compact" tonal />
</stacklayout>
