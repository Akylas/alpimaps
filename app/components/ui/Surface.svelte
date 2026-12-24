<script lang="ts">
    // A surface of the design: a grouped card, something floating over the map, or a docked sheet. Only
    // the floating one and the sheet are glass, and only where the system has it: iOS 26+ draws its own
    // material, the other platforms keep the container fill of `.ui-floating` / `.ui-sheet`.
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import type { GridLayout } from '@nativescript/core';
    import { isGlass } from '~/helpers/theme';
    import { classes } from './classes';

    export let kind: 'card' | 'floating' | 'sheet' = 'card';
    /** floating only: `round` for a button, `capsule` for a bar */
    export let shape: 'round' | 'capsule' = null;
    /** sheet only: the edge it is docked to, the free side is the one rounded. `top` is a panel hanging from the top of the screen */
    export let edge: 'bottom' | 'top' = 'bottom';
    /** iOS 26, floating only: the surface is one system glass button under its content, which reacts to touch like the system's. The content must then take no touch: `onTap` and `onLongPress` are the surface's */
    export let interactive = false;
    export let onTap: (event) => void = null;
    export let onLongPress: (event) => void = null;
    /** the host moves with its surface (a panel that slides): it is told when the surface is laid out again */
    export let onLayoutChanged: () => void = null;
    let className: string = null;
    export { className as class };

    let surface: NativeViewElementNode<GridLayout>;

    /** the view itself, for a host that measures or animates it */
    export function getView() {
        return surface?.nativeView;
    }

    // only a host that moves with its surface listens: the others get no native layout listener
    function layoutListener(node: NativeViewElementNode<GridLayout>, handler: () => void) {
        const view = node.nativeView;
        let listener: () => void = null;
        const listen = (next: () => void) => {
            if (listener) {
                view.off('layoutChanged', listener);
                listener = null;
            }
            if (next) {
                listener = () => next();
                view.on('layoutChanged', listener);
            }
        };
        listen(handler);
        return { update: listen, destroy: () => listen(null) };
    }

    $: glass = __IOS__ && isGlass && kind !== 'card';
    $: glassButton = glass && interactive;
    $: surfaceClass = glassButton ? className : classes(`ui-${kind}`, kind === 'floating' && shape, kind === 'sheet' && edge === 'top' && 'top', glass && 'glass', className);
    $: glassProps = glass && !glassButton ? { iosGlassEffect: 'regular' } : {};
    // the button draws its lift outside the surface, which then must not clip it
    $: clipProps = glassButton ? { clipToBounds: false } : {};
</script>

<gridlayout bind:this={surface} class={surfaceClass} {...clipProps} {...$$restProps} {...glassProps} use:layoutListener={onLayoutChanged}>
    {#if glassButton}
        <mdbutton class={classes('ui-glassbutton', shape)} variant="glass" on:tap={(event) => onTap?.(event)} on:longPress={(event) => onLongPress?.(event)} />
    {/if}
    <slot />
</gridlayout>
