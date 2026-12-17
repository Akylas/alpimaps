<script lang="ts">
    // A few modes picked by an icon (travel mode: walk, bike, car...), in a card of a settings sheet. iOS 26: the system segmented
    // control (the chosen mode shows its name), or with `variant="bar"` the system tab bar itself (a capsule of glass, its lens slides
    // to the chosen mode and follows a drag), through `ui-bottomnavigationbar`. Elsewhere (Android: a connected button group of
    // Material 3 Expressive): the chosen one opens to show its name next to its icon.
    // A value and a callback, no store. An option has the glyph `icon` and, for the system bar, the native `image` (`res://ph_…`).
    import { Utils } from '@nativescript/core';
    import { isEInk, isGlass } from '~/helpers/theme';
    import { colors, fonts } from '~/variables';
    import { classes } from './classes';
    import Segmented from './Segmented.svelte';
    import Surface from './Surface.svelte';

    export let options: { value: string | number; icon: string; image?: string; title: string }[];
    export let value: string | number;
    export let onChange: (value: string | number) => void = null;
    /** iOS 26: `segmented` (the system segmented control, the chosen mode with its name) or `bar` (the system tab bar) */
    export let variant: 'segmented' | 'bar' = 'segmented';
    /** inside a card of a settings sheet (the default), or alone on a surface of its own, like the top of a panel */
    export let card = true;
    /** hold the chosen mode for its settings: the chosen one carries the tune glyph that says so (UX rule 2) */
    export let onSettings: (event: unknown) => void = null;
    /** the settings of the chosen mode are not its defaults: a dot after its name (iOS, e-ink) */
    export let modified = false;
    let className: string = null;
    export { className as class };

    // the capsule of the system bar is this much shorter than the frame it is given
    const BAR_EXTRA = 12;

    $: segments = options.map((option) => ({ ...option, hint: onSettings ? 'ph-sliders-horizontal' : undefined, marked: modified }));
    $: selectedIndex = Math.max(
        0,
        options.findIndex((option) => option.value === value)
    );

    // The compact size class makes the system bar fill its slot instead of hugging its items (the title then sits under the icon, of the chosen mode only: UIKit has no inline layout there).
    function handleLoaded(event: {
        object: {
            nativeViewProtected?: UITabBar;
            selectedTabIndex: number;
            updateTitles: () => void;
            layoutNativeView: (left: number, top: number, right: number, bottom: number) => void;
            _setNativeViewFrame: (bar: UITabBar, frame: CGRect) => void;
        };
    }) {
        const view = event.object;
        const bar = view.nativeViewProtected;
        if (!bar) {
            return;
        }
        bar.traitOverrides.horizontalSizeClass = UIUserInterfaceSizeClass.Compact;
        bar.traitOverrides.verticalSizeClass = UIUserInterfaceSizeClass.Compact;
        // the plugin lays the bar out as wide as the screen, and as high as the system bar with the home indicator: its slot is what it fills
        view.layoutNativeView = (left, top, right, bottom) => {
            const { toDeviceIndependentPixels: dips } = Utils.layout;
            view._setNativeViewFrame(bar, CGRectMake(dips(left), dips(top), dips(right - left), dips(bottom - top) + BAR_EXTRA));
        };
        // the bar coerced its index to none while it had no tab, so it shows no title: tell it again, and give UIKit the items back so it
        // lays the titles out
        view.selectedTabIndex = selectedIndex;
        view.updateTitles();
        UIView.performWithoutAnimation(() => {
            bar.setItemsAnimated(bar.items, false);
            // the bar selected the first tab: the chosen one
            bar.selectedItem = bar.items.objectAtIndex(selectedIndex);
        });
    }

    function handleSelected(event: { newIndex: number }) {
        const option = options[event.newIndex];
        if (option && option.value !== value) {
            onChange?.(option.value);
        }
    }
</script>

<!-- the card of a section, the same on every platform: only the bar inside is native -->
<!-- the native bars give no touch of their own to a hold: it is the card's, which is the chosen mode's settings -->
<gridlayout class={classes(card && 'ui-sheet-row only', className)} padding={card ? 8 : 0} on:longPress={(event) => isGlass && onSettings?.(event)}>
{#if isGlass && variant === 'segmented'}
    <Segmented height={40} {onChange} options={segments} titleOnSelected={true} {value} {...$$restProps} />
{:else if isGlass}
    <bottomnavigationbar activeColor={$colors.colorPrimary} class="ui-choicebar-system" inactiveColor={$colors.colorOnSurface} selectedTabIndex={selectedIndex} titleVisibility="selected" {...$$restProps} on:loaded={handleLoaded} on:tabSelected={handleSelected}>
        {#each options as option (option.value)}
            <bottomnavigationtab icon={option.image} title={option.title} />
        {/each}
    </bottomnavigationbar>
{:else}
    <Surface class="ui-choicebar" kind="floating" shape="capsule" {...$$restProps}>
        <!-- the chosen one is wider: it holds its name -->
        <gridlayout columns={options.map((option) => (option.value === value ? '2.6*' : '*')).join(',')}>
            {#each options as option, index}
                <gridlayout class={classes('ui-choice', index === 0 && 'first', index === options.length - 1 && 'last', option.value === value && 'selected')} col={index} on:tap={() => option.value !== value && onChange?.(option.value)} on:longPress={(event) => option.value === value && onSettings?.(event)}>
                    <label class="ui-choice-label" horizontalAlignment="center" lineBreak="end" maxLines={1} verticalAlignment="middle">
                        <span fontFamily={$fonts.ph} fontSize={20} text={option.icon} />
                        <span fontSize={15} text={option.value === value ? '  ' + option.title : ''} />
                        <span fontFamily={$fonts.ph} fontSize={16} text={option.value === value && onSettings ? '  ph-sliders-horizontal' : ''} />
                        <span color={isEInk ? 'white' : $colors.colorPrimary} fontFamily={$fonts.phf} fontSize={7} text={option.value === value && modified && !__ANDROID__ ? ' phf-circle' : ''} />
                    </label>
                </gridlayout>
            {/each}
        </gridlayout>
    </Surface>
{/if}
</gridlayout>
