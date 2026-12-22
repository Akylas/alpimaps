<script lang="ts">
    // A slider setting bound to a store: the row (`SettingRow`) with the value chip that asks for a number on a tap, and a reset that goes
    // back to the default, which a store without `reset` does not have.
    import { prompt } from '@nativescript-community/ui-dialogs';
    import { showError } from '@shared/utils/showError';
    import type { Readable, Writable } from 'svelte/store';
    import SettingRow from '~/components/ui/SettingRow.svelte';
    import { sliderScale } from '~/components/ui/sliderScale';

    export let title: string;
    export let description: string = null;
    export let store: Writable<number> & { reset?: () => void };
    export let min: number;
    export let max: number;
    export let step = 1;
    export let format: (value: number) => string = null;
    /** the leading icon of the title line: a Phosphor glyph */
    export let icon: string = null;
    /** an info glyph follows the title, which then calls this */
    export let onInfo: () => void = null;
    /** a settings button after the value chip */
    export let onSettings: () => void = null;
    /** Whether the value is not the default: a glyph goes back to it, while the long press always does. */
    export let overridden: Readable<boolean> = null;
    let className: string = null;
    export { className as class };

    // a recycled row can get another `format`: the label follows it
    $: displayed = format ? format($store) : $store.toFixed(sliderScale({ min, max, step }).decimals);

    function resetValue() {
        store.reset?.();
    }

    async function promptForValue() {
        try {
            const result = await prompt({
                title,
                defaultText: String($store),
                capitalizationType: 'none',
                textFieldProperties: { keyboardType: 'number' }
            });
            if (result?.result && result.text?.length) {
                const value = parseFloat(result.text);
                if (!isNaN(value)) {
                    store.set(Math.max(min, Math.min(max, value)));
                }
            }
        } catch (error) {
            showError(error);
        }
    }
</script>

<SettingRow
    changed={$overridden}
    class={className}
    {description}
    {icon}
    {onInfo}
    onReset={resetValue}
    {onSettings}
    onSlide={(value) => store.set(value)}
    onValueTap={promptForValue}
    slider={{ min, max, step, value: $store }}
    {title}
    valueText={displayed}
    {...$$restProps}
/>
