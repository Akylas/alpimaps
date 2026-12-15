<script lang="ts">
    // Two to four short choices under a row (UX rule 18), the system control: a segmented control on iOS, a connected
    // button group on Android. A value and a callback, no store: the caller decides where the value lives.
    // An icon is a native image (a `res://` Phosphor name, see the README).
    import { SegmentedBarItem } from '@nativescript-community/ui-segmentedbar';

    interface Option {
        value: string | number;
        title?: string;
        icon?: string;
    }

    export let options: Option[];
    export let value: string | number;
    export let onChange: (value: string | number) => void = null;
    let className: string = null;
    export { className as class };

    // the bar takes its items as a property: its children are added one at a time, which its item list does not support.
    // The plugin's item class is not the core one the element is typed with
    function createItem(option: Option): any {
        return Object.assign(new SegmentedBarItem(), { title: option.title ?? '', src: option.icon ?? undefined });
    }
    $: items = options.map(createItem);
    $: selectedIndex = Math.max(
        0,
        options.findIndex((option) => option.value === value)
    );

    function handleSelected(event: { value: number }) {
        const option = options[event.value];
        if (option && option.value !== value) {
            onChange?.(option.value);
        }
    }
</script>

<segmentedbar class={className} {items} {selectedIndex} {...$$restProps} on:selectedIndexChange={handleSelected} />
