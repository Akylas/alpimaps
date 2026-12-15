<script lang="ts">
    // A few modes picked by an icon (travel mode: walk, bike, car...). iOS 26: the look of the system tab bar, a capsule of
    // glass with the icon over a label, and a lens of glass that slides to the chosen one. Elsewhere (Android: a connected
    // button group of Material 3 Expressive): the chosen one opens to show its name. A value and a callback, no store.
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { CoreTypes, type EventData, type View } from '@nativescript/core';
    import { isGlass } from '~/helpers/theme';
    import { fonts } from '~/variables';
    import { classes } from './classes';
    import { reducedMotion } from './motion';
    import Surface from './Surface.svelte';

    export let options: { value: string | number; icon: string; title: string }[];
    export let value: string | number;
    export let onChange: (value: string | number) => void = null;
    let className: string = null;
    export { className as class };

    const MOVE_DURATION = 320;
    const lensGlass = { variant: 'regular', interactive: true };

    $: selectedIndex = Math.max(
        0,
        options.findIndex((option) => option.value === value)
    );

    // iOS 26: equal items, the lens moves under the chosen one
    let barWidth = 0;
    $: itemWidth = options.length ? barWidth / options.length : 0;

    // layoutChanged can come before the listener is there: the width is also read once the view is loaded
    function measure(event: EventData) {
        const width = Math.round((event.object as View).getActualSize().width);
        if (width && width !== barWidth) {
            barWidth = width;
        }
    }

    function slide(node: NativeViewElementNode<View>, target: { x: number; w: number }) {
        let placed = false;
        function apply(next: { x: number; w: number }) {
            const view = node.nativeView;
            if (!view || !next.w) {
                return;
            }
            if (!placed || reducedMotion()) {
                view.width = { value: next.w, unit: 'dip' };
                view.translateX = next.x;
                placed = true;
                return;
            }
            view.animate({ translate: { x: next.x, y: 0 }, duration: MOVE_DURATION, curve: CoreTypes.AnimationCurve.easeInOut }).catch(() => null);
        }
        apply(target);
        return { update: apply };
    }
</script>

{#if isGlass}
    <Surface class={classes('ui-choicebar', className)} kind="floating" shape="capsule" {...$$restProps}>
        <!-- a tone of its own: the glass of the capsule does not read on a glass sheet -->
        <gridlayout class="ui-choice-track" />
        <absolutelayout on:layoutChanged={measure} on:loaded={measure}>
            <gridlayout class="ui-choice-lens" {...{ iosGlassEffect: lensGlass }} use:slide={{ x: selectedIndex * itemWidth, w: itemWidth }} />
            {#each options as option, index}
                <!-- not keyed: in a recycled list template the choices are updated in place -->
                <gridlayout class={classes('ui-choice-tab', option.value === value && 'selected')} rows="auto,auto" use:slide={{ x: index * itemWidth, w: itemWidth }} on:tap={() => option.value !== value && onChange?.(option.value)}>
                    <label class="ui-choice-icon" fontFamily={$fonts.ph} horizontalAlignment="center" text={option.icon} />
                    <label class="ui-choice-title" horizontalAlignment="center" lineBreak="end" maxLines={1} row={1} text={option.title} />
                </gridlayout>
            {/each}
        </absolutelayout>
    </Surface>
{:else}
    <Surface class={classes('ui-choicebar', className)} kind="floating" shape="capsule" {...$$restProps}>
        <!-- the chosen one is wider: it holds its name -->
        <gridlayout columns={options.map((option) => (option.value === value ? '2.6*' : '*')).join(',')}>
            {#each options as option, index}
                <gridlayout class={classes('ui-choice', index === 0 && 'first', index === options.length - 1 && 'last', option.value === value && 'selected')} col={index} on:tap={() => option.value !== value && onChange?.(option.value)}>
                    <label class="ui-choice-label" horizontalAlignment="center" lineBreak="end" maxLines={1} verticalAlignment="middle">
                        <span fontFamily={$fonts.ph} text={option.icon} />
                        <span text={option.value === value ? '  ' + option.title : ''} />
                    </label>
                </gridlayout>
            {/each}
        </gridlayout>
    </Surface>
{/if}
