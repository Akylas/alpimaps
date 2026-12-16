<script lang="ts">
    // A surface of the design: a grouped card, something floating over the map, or a docked sheet. Only
    // the floating one and the sheet are glass, and only where the system has it: iOS 26+ draws its own
    // material, the other platforms keep the container fill of `.ui-floating` / `.ui-sheet`.
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import type { GridLayout } from '@nativescript/core';
    import { isGlass } from '~/helpers/theme';
    import { classes } from './classes';
    import { fitGlass } from './glass';

    export let kind: 'card' | 'floating' | 'sheet' = 'card';
    /** floating only: `round` for a button, `capsule` for a bar */
    export let shape: 'round' | 'capsule' = null;
    let className: string = null;
    export { className as class };

    let surface: NativeViewElementNode<GridLayout>;

    $: glass = kind !== 'card' && isGlass;
    $: surfaceClass = classes(`ui-${kind}`, kind === 'floating' && shape, glass && 'glass', className);
    $: glassProps = glass ? { iosGlassEffect: 'regular' } : {};
</script>

<gridlayout bind:this={surface} class={surfaceClass} {...$$restProps} {...glassProps} on:layoutChanged={() => glass && fitGlass(surface.nativeView)}>
    <slot />
</gridlayout>
