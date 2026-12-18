<script lang="ts">
    // Two to five short choices under a row or at the top of a panel (UX rule 18), the system control: a segmented control
    // on iOS, a connected button group on Android. A value and a callback, no store: the caller decides where the value lives.
    // An option is a title, an icon (a Phosphor glyph, `ph-name`) or both: both are one rich text, which iOS draws into an
    // image because a segment there only shows plain text.
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { SegmentedBar, SegmentedBarItem } from '@nativescript-community/ui-segmentedbar';
    import { tick } from 'svelte';
    import { Color, FormattedString, ImageSource, Span } from '@nativescript/core';
    import { colors, fonts } from '~/variables';

    interface Option {
        value: string | number;
        title?: string;
        icon?: string;
        /** iOS: the native image (`res://ph_…`) of an icon-only segment, a template the control tints (no rendering) */
        image?: string;
        /** the glyph after the title of the chosen one: it says the segment has a hold (UX rule 2) */
        hint?: string;
        /** a dot after the title of the chosen one: what the segment stands for is not at its defaults */
        marked?: boolean;
    }

    export let options: Option[];
    export let value: string | number;
    export let onChange: (value: string | number) => void = null;
    /** the icon over the title instead of before it */
    export let stacked = false;
    /** icon and title only on the chosen one, the others keep the icon (travel mode) */
    export let titleOnSelected = false;
    let className: string = null;
    export { className as class };

    // iOS draws the rich text into an image that keeps the colors of its spans: the only place a component needs a color
    // value. Android colors the text by the state of the segment
    function span(text: string, fontSize: number, fontFamily?: string, color?: string) {
        const result = new Span();
        result.text = text;
        result.fontSize = fontSize;
        if (fontFamily) {
            result.fontFamily = fontFamily;
        }
        if (__IOS__ || color) {
            result.color = new Color(color ?? $colors.colorOnSurface);
        }
        return result;
    }

    // the arguments after the option only make the item be made again when they change
    // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars
    function createItem(option: Option, chosen: boolean, ..._dependencies: unknown[]): any {
        const item = new SegmentedBarItem();
        if (option.icon && option.title && (!titleOnSelected || chosen)) {
            const formatted = new FormattedString();
            formatted.spans.push(span(option.icon, stacked ? 22 : 18, $fonts.ph), span((stacked ? '\n' : '  ') + option.title, stacked ? 12 : 14));
            if (chosen && option.hint) {
                formatted.spans.push(span('  ' + option.hint, 14, $fonts.ph));
            }
            if (chosen && option.marked) {
                formatted.spans.push(span(' phf-circle', 7, $fonts.phf, $colors.colorPrimary));
            }
            item.formattedText = formatted;
        } else if (option.icon && __IOS__ && option.image) {
            Object.assign(item, { image: ImageSource.fromFileOrResourceSync(option.image) });
        } else if (option.icon) {
            const formatted = new FormattedString();
            formatted.spans.push(span(option.icon, 20, $fonts.ph));
            item.formattedText = formatted;
        } else {
            Object.assign(item, { title: option.title ?? '' });
        }
        return item;
    }

    // the bar takes its items as a property: its children are added one at a time, which its item list does not support.
    // The plugin's item class is not the core one the element is typed with
    // What the bar shows. Not `value` alone: a bar in a list template keeps the value it was made with, so a tap back to it would
    // look like no change. The caller's `value` still wins when it changes.
    let shown = value;
    $: shown = value;

    $: items = options.map((option) => createItem(option, titleOnSelected && option.value === shown, $colors, stacked));
    $: selectedIndex = Math.max(
        0,
        options.findIndex((option) => option.value === shown)
    );

    // new items (the chosen one shows its title) clear the native selection while the bar still thinks it has one
    let bar: NativeViewElementNode<SegmentedBar>;
    $: if (items && bar) {
        void tick().then(() => {
            if (__IOS__) {
                const control = bar?.nativeView?.ios;
                if (control && control.selectedSegmentIndex !== selectedIndex) {
                    control.selectedSegmentIndex = selectedIndex;
                }
            } else {
                // the group has no checked button after its buttons are made again: the plugin does not check the one that is chosen
                const group = bar?.nativeView?.android;
                const button = group?.getChildAt(selectedIndex);
                if (button && group.getCheckedButtonId() !== button.getId()) {
                    group.check(button.getId());
                }
            }
        });
    }

    function handleSelected(event: { value: number }) {
        const option = options[event.value];
        if (option && option.value !== shown) {
            shown = option.value;
            onChange?.(option.value);
        }
    }
</script>

<segmentedbar bind:this={bar} class={className} {items} {selectedIndex} {...$$restProps} on:selectedIndexChange={handleSelected} />
