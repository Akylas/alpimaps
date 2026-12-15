<script lang="ts">
    // A surface of the design: a grouped card, something floating over the map, or a docked sheet. Only
    // the floating one is glass, and only where the system has it: iOS 26+ draws its own material, the
    // other platforms keep the container fill of `.ui-floating`.
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import type { GridLayout } from '@nativescript/core';
    import { isGlass } from '~/helpers/theme';
    import { classes } from './classes';

    export let kind: 'card' | 'floating' | 'sheet' = 'card';
    /** floating only: `round` for a button, `capsule` for a bar */
    export let shape: 'round' | 'capsule' = null;
    /** the one main action of a surface tints its glass */
    export let tint: string = null;
    /** glass reacts to touch: buttons yes, a bar of content no */
    export let interactive = false;
    let className: string = null;
    export { className as class };

    let surface: NativeViewElementNode<GridLayout>;

    $: glass = kind === 'floating' && isGlass;
    $: surfaceClass = classes(`ui-${kind}`, kind === 'floating' && shape, glass && 'glass', className);
    $: glassProps = glass ? { iosGlassEffect: { variant: 'regular', interactive, tint } } : {};

    // the glass view of the system only follows the width of its surface: when the content grows, it is told
    function fitGlass() {
        const effectView = glass && __IOS__ ? Reflect.get(surface.nativeView, '_glassEffectView') : null;
        if (effectView) {
            effectView.frame = surface.nativeView.ios.bounds;
        }
    }
</script>

<gridlayout bind:this={surface} class={surfaceClass} {...$$restProps} {...glassProps} on:layoutChanged={fitGlass}>
    <slot />
</gridlayout>
