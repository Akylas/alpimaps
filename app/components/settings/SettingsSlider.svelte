<script lang="ts">
    // A slider setting of a page, as the slider row of the design: the title, what it does, the value chip, the slider under them, in the
    // card part of the row. The value lives where the item says: in its store, else in `ApplicationSettings` under its key.
    import { ApplicationSettings } from '@nativescript/core';
    import { derived, get, writable } from 'svelte/store';
    import StoreSlider from '~/components/settings/StoreSlider.svelte';
    import { type RowPosition, classes } from '~/components/ui/classes';
    import { isEInk } from '~/helpers/theme';

    interface SliderItem {
        key?: string;
        title: string;
        description?: string | (() => string);
        icon?: string;
        min: number;
        max: number;
        step?: number;
        default?: number;
        position?: RowPosition;
        store?: { set: (value: number) => void; reset?: () => void };
        currentValue?: () => number;
        formatter?: (value: number) => unknown;
        valueFormatter?: (value: number) => unknown;
        onUpdate?: (key: string, value: unknown, defaultValue: unknown) => void;
    }

    export let item: SliderItem;

    function createStore(source: SliderItem) {
        const read = () => source.currentValue?.() ?? source.default ?? source.min;
        const current = writable(read());
        const changed = () => source.onUpdate?.('key', source.key, source.default);
        const store = {
            subscribe: current.subscribe,
            set(value: number) {
                if (source.store) {
                    source.store.set(value);
                } else {
                    ApplicationSettings.setNumber(source.key, value);
                }
                current.set(value);
                changed();
            },
            update(updater: (value: number) => number) {
                store.set(updater(get(current)));
            },
            reset() {
                if (source.store) {
                    source.store.reset?.();
                } else {
                    ApplicationSettings.remove(source.key);
                }
                current.set(read());
                changed();
            }
        };
        return store;
    }

    $: store = createStore(item);
    $: description = typeof item.description === 'function' ? item.description() : item.description;
    $: overridden = derived(store, (value) => item.default !== undefined && value !== item.default);
    // a continuous value (no step) takes a hundred notches
    $: step = item.step > 0 ? item.step : (item.max - item.min) / 100;
    $: formatter = item.valueFormatter ?? item.formatter;
    $: format = (value: number) => String(formatter ? formatter(value) : value);
    $: separated = item.position === 'first' || item.position === 'middle';
</script>

<gridlayout class={classes('ui-row', 'carded', item.position)} padding={0}>
    <StoreSlider {description} {format} icon={item.icon} max={item.max} min={item.min} {overridden} {step} {store} title={item.title} />
    <absolutelayout class="ui-row-separator" marginBottom={0} marginLeft={isEInk ? 0 : item.icon ? 60 : 16} marginRight={isEInk ? 0 : 16} visibility={separated ? 'visible' : 'collapse'} />
</gridlayout>
