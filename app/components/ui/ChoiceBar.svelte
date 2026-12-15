<script lang="ts">
    // A few modes picked by an icon (travel mode: walk, bike, car...): the chosen one opens to show its name next to its icon.
    // Android: a connected button group (Material 3 Expressive). iOS 26: a capsule of glass with a lens of glass under the
    // chosen one, which lifts when touched and follows the finger, then settles on the nearest mode, like the system tab bar.
    // A value and a callback, no store. On iOS the items are placed by `choiceLayout` and moved, not laid out in columns.
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { CoreTypes, type EventData, type PanGestureEventData, type TouchGestureEventData, type View } from '@nativescript/core';
    import { isGlass } from '~/helpers/theme';
    import { fonts } from '~/variables';
    import { choiceLayout } from './choiceLayout';
    import { classes } from './classes';
    import { reducedMotion } from './motion';
    import Surface from './Surface.svelte';

    export let options: { value: string | number; icon: string; title: string }[];
    export let value: string | number;
    export let onChange: (value: string | number) => void = null;
    let className: string = null;
    export { className as class };

    const MOVE_DURATION = 320;
    const LIFT_SCALE = 1.1;
    const lensGlass = { variant: 'regular', interactive: true };

    $: selectedIndex = Math.max(
        0,
        options.findIndex((option) => option.value === value)
    );

    // iOS 26
    let barWidth = 0;
    let lens: NativeViewElementNode<View>;
    let dragging = false;
    let dragStart = 0;
    $: layout = choiceLayout(options.length, selectedIndex, barWidth, 0);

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
            if (!view || !next?.w || dragging) {
                return;
            }
            if (!placed || reducedMotion()) {
                view.width = { value: next.w, unit: 'dip' };
                view.translateX = next.x;
                placed = true;
                return;
            }
            view.animate({ translate: { x: next.x, y: 0 }, width: next.w, duration: MOVE_DURATION, curve: CoreTypes.AnimationCurve.easeInOut }).catch(() => null);
        }
        apply(target);
        return { update: apply };
    }

    // the lens lifts under the finger, follows it, and settles on the mode it is over when the finger leaves
    function lift(up: boolean) {
        lens?.nativeView?.animate({ scale: { x: up ? LIFT_SCALE : 1, y: up ? LIFT_SCALE : 1 }, duration: 180 }).catch(() => null);
    }

    function onTouch(event: TouchGestureEventData) {
        if (event.action === 'down') {
            lift(true);
        } else if (event.action === 'up' || event.action === 'cancel') {
            lift(false);
        }
    }

    function onPan(event: PanGestureEventData) {
        const view = lens?.nativeView;
        const current = layout[selectedIndex];
        if (!view || !current) {
            return;
        }
        if (event.state === 1) {
            dragging = true;
            dragStart = current.x;
        } else if (event.state === 2) {
            view.translateX = Math.min(Math.max(dragStart + event.deltaX, 0), barWidth - current.w);
        } else if (event.state === 3) {
            dragging = false;
            const center = view.translateX + current.w / 2;
            const index = layout.findIndex((item) => center >= item.x && center < item.x + item.w);
            const target = options[index < 0 ? selectedIndex : index];
            if (target.value !== value) {
                onChange?.(target.value);
            } else {
                view.animate({ translate: { x: current.x, y: 0 }, duration: MOVE_DURATION }).catch(() => null);
            }
        }
    }
</script>

{#if isGlass}
    <Surface class={classes('ui-choicebar', className)} kind="floating" shape="capsule" {...$$restProps}>
        <!-- a tone of its own: the glass of the capsule does not read on a glass sheet -->
        <gridlayout class="ui-choice-track" />
        <absolutelayout on:layoutChanged={measure} on:loaded={measure} on:pan={onPan} on:touch={onTouch}>
            <gridlayout bind:this={lens} class="ui-choice-lens" {...{ iosGlassEffect: lensGlass }} use:slide={layout[selectedIndex]} />
            {#each options as option, index}
                <!-- not keyed: in a recycled list template the choices are updated in place; the same spans always -->
                <gridlayout class={classes('ui-choice-tab', option.value === value && 'selected')} use:slide={layout[index]} on:tap={() => option.value !== value && onChange?.(option.value)}>
                    <label class="ui-choice-label" horizontalAlignment="center" lineBreak="end" maxLines={1} verticalAlignment="middle">
                        <span fontFamily={$fonts.ph} fontSize={22} text={option.icon} />
                        <span fontSize={15} text={option.value === value ? '  ' + option.title : ''} />
                    </label>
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
                        <span fontFamily={$fonts.ph} fontSize={20} text={option.icon} />
                        <span fontSize={15} text={option.value === value ? '  ' + option.title : ''} />
                    </label>
                </gridlayout>
            {/each}
        </gridlayout>
    </Surface>
{/if}
