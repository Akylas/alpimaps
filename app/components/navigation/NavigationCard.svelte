<script lang="ts">
    // A card floating over the map while navigating: the maneuver banner and the banners a feature adds under it. The system glass on
    // iOS 26+, a container elsewhere; its radius is `.nav-card`'s.
    import Surface from '~/components/ui/Surface.svelte';
</script>

<Surface class="ui-floating-card nav-card" kind="floating" {...$$restProps}>
    <slot />
</Surface>
