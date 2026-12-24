<script lang="ts">
    // A card floating over the map, the page of the results pager: the system glass on iOS 26+, a container elsewhere. The content
    // (a place, later a route) fills it, 14 from the edge; the card is only the shell, its height is the content's.
    import Surface from './Surface.svelte';

    export let onTap: (event) => void = null;
    let className: string = null;
    export { className as class };
</script>

<Surface class={className ? `ui-floating-card ${className}` : 'ui-floating-card'} kind="floating" {...$$restProps}>
    <gridlayout class="ui-floating-card-content" clipToBounds={false} on:tap={(event) => onTap?.(event)}>
        <slot />
    </gridlayout>
</Surface>
