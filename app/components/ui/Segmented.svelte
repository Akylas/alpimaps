<script lang="ts">
    // Two to five short choices under a row or at the top of a panel (UX rule 18), the system control: a segmented control
    // on iOS, a connected button group on Android. A value and a callback, no store: the caller decides where the value lives.
    // An option is a title, an icon (a Phosphor glyph, `ph-name`) or both: both are one rich text, which iOS draws into an
    // image because a segment there only shows plain text.
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { SegmentedBar, SegmentedBarItem } from '@nativescript-community/ui-segmentedbar';
    import { Color, FormattedString, ImageSource, Span } from '@nativescript/core';
    import { afterUpdate } from 'svelte';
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
        if (color) {
            result.color = new Color(color);
        }
        return result;
    }

    // the item is made again when its arguments change: they are the colors and the layout it reads
    function createItem(option: Option, chosen: boolean, textColor: string, accentColor: string, vertical: boolean) {
        const item = new SegmentedBarItem();
        const spansColor = __IOS__ ? textColor : undefined;
        if (option.icon && option.title && (!titleOnSelected || chosen)) {
            const formatted = new FormattedString();
            formatted.spans.push(span(option.icon, vertical ? 22 : 18, $fonts.ph, spansColor), span((vertical ? '\n' : '  ') + option.title, vertical ? 12 : 14, undefined, spansColor));
            if (chosen && option.hint) {
                formatted.spans.push(span('  ' + option.hint, 14, $fonts.ph, spansColor));
            }
            if (chosen && option.marked) {
                formatted.spans.push(span(' phf-circle', 7, $fonts.phf, accentColor));
            }
            item.formattedText = formatted;
        } else if (option.icon && __IOS__ && option.image) {
            item.src = ImageSource.fromFileOrResourceSync(option.image);
        } else if (option.icon) {
            const formatted = new FormattedString();
            formatted.spans.push(span(option.icon, 20, $fonts.ph, spansColor));
            item.formattedText = formatted;
        } else {
            item.title = option.title ?? '';
        }
        return item;
    }

    // What the bar shows. Not `value` alone: a bar in a list template keeps the value it was made with, so a tap back to it would
    // look like no change. The caller's `value` still wins when it changes.
    let shown = value;
    $: shown = value;

    // the bar takes its items as a property: its children are added one at a time, which its item list does not support
    // the items follow the chosen one only when it changes what they show: Android buttons made again on each tap showed the wrong container color
    $: titledValue = titleOnSelected ? shown : undefined;
    $: items = options.map((option) => createItem(option, titleOnSelected && option.value === titledValue, $colors.colorOnSurface, $colors.colorPrimary, stacked));
    $: selectedIndex = Math.max(
        0,
        options.findIndex((option) => option.value === shown)
    );

    function handleSelected(event: { value: number }) {
        const option = options[event.value];
        if (option && option.value !== shown) {
            shown = option.value;
            onChange?.(option.value);
        }
    }

    // An icon or rich text segment has no plain title: VoiceOver reads the image (iOS), TalkBack the glyph (Android).
    // The title of the option is its label; the system announces the chosen one as selected.
    let bar: NativeViewElementNode<SegmentedBar>;
    function labelSegments() {
        const native = bar?.nativeView;
        if (!native) {
            return;
        }
        options.forEach((option, index) => {
            if (!option.title) {
                return;
            }
            if (__IOS__) {
                const image = native.ios?.imageForSegmentAtIndex(index);
                if (image) {
                    image.accessibilityLabel = option.title;
                }
            } else {
                native.android?.getChildAt(index)?.setContentDescription(option.title);
            }
        });
    }
    afterUpdate(labelSegments);
</script>

<segmentedbar bind:this={bar} class={className} {items} {selectedIndex} {...$$restProps} on:selectedIndexChange={handleSelected} />
