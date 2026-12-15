<script lang="ts">
    // Two to five short choices under a row or at the top of a panel (UX rule 18), the system control: a segmented control
    // on iOS, a connected button group on Android. A value and a callback, no store: the caller decides where the value lives.
    // An option is a title, an icon (a Phosphor glyph, `ph-name`) or both: both are one rich text, which iOS draws into an
    // image because a segment there only shows plain text.
    import { SegmentedBarItem } from '@nativescript-community/ui-segmentedbar';
    import { Color, FormattedString, Span } from '@nativescript/core';
    import { colors, fonts } from '~/variables';

    interface Option {
        value: string | number;
        title?: string;
        icon?: string;
    }

    export let options: Option[];
    export let value: string | number;
    export let onChange: (value: string | number) => void = null;
    /** the icon over the title instead of before it */
    export let stacked = false;
    let className: string = null;
    export { className as class };

    // iOS draws the rich text into an image that keeps the colors of its spans: the only place a component needs a color
    // value. Android colors the text by the state of the segment
    function span(text: string, fontSize: number, fontFamily?: string) {
        const result = new Span();
        result.text = text;
        result.fontSize = fontSize;
        if (fontFamily) {
            result.fontFamily = fontFamily;
        }
        if (__IOS__) {
            result.color = new Color($colors.colorOnSurface);
        }
        return result;
    }

    // the arguments after the option only make the item be made again when they change
    // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars
    function createItem(option: Option, ..._dependencies: unknown[]): any {
        const item = new SegmentedBarItem();
        if (option.icon && option.title) {
            const formatted = new FormattedString();
            formatted.spans.push(span(option.icon, stacked ? 22 : 18, $fonts.ph), span((stacked ? '\n' : '  ') + option.title, stacked ? 12 : 14));
            item.formattedText = formatted;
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
    $: items = options.map((option) => createItem(option, $colors, stacked));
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
