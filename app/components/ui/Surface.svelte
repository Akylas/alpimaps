<script lang="ts">
    // A surface of the design: a grouped card, something floating over the map, or a docked sheet. Only
    // the floating one is glass, and only where the system has it: iOS 26+ draws its own material, the
    // other platforms keep the container fill of `.ui-floating`.
    import { isGlass } from '~/helpers/theme';
    import { classes } from './classes';

    export let kind: 'card' | 'floating' | 'sheet' = 'card';
    /** floating only: `round` for a button, `capsule` for a bar */
    export let shape: 'round' | 'capsule' = null;
    let className: string = null;
    export { className as class };

    $: glass = __IOS__ && isGlass && kind === 'floating';
    $: surfaceClass = classes(`ui-${kind}`, kind === 'floating' && shape, glass && 'glass', className);
    $: glassProps = glass ? { iosGlassEffect: 'regular' } : {};
</script>

<gridlayout class={surfaceClass} {...$$restProps} {...glassProps}>
    <slot />
</gridlayout>
