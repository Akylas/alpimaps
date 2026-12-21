<script lang="ts">
    // A page with a map: the map is pinned under the bar and only the content under it scrolls (the default slot, a scrollview or a list).
    // The button over the map takes it to the whole page, the content stepping aside, and back. `hidden` folds the map away.
    // Buttons of the page's own go in the `buttons` slot, under the first one.
    import { lc } from '~/helpers/locale';
    import RoundButton from './RoundButton.svelte';

    /** the map's height beside the content */
    export let height = 120;
    export let expanded = false;
    export let hidden = false;
    /** with the map expanded, a button hands the place over to the main map */
    export let onMainMap: () => void = null;
    let className: string = null;
    export { className as class };

    function toggle() {
        expanded = !expanded;
    }
</script>

<!-- the page's own area: under the bar, not under it (a layout would overflow the safe area on iOS) -->
<gridlayout class={className} ios:iosOverflowSafeAreaEnabled={false} rows={expanded ? '*,auto' : 'auto,*'} {...$$restProps}>
    <gridlayout class="ui-pinned-map" height={expanded ? 'auto' : height} visibility={hidden ? 'collapse' : 'visible'}>
        <slot name="map" />
        <slot name="overlay" />
        <stacklayout class="ui-pinned-buttons" horizontalAlignment="right" verticalAlignment="top">
            <RoundButton
                class="ui-pinned-button"
                accessibilityLabel={expanded ? lc('map_shrink') : lc('map_expand')}
                floating
                icon={expanded ? 'ph-arrows-in-simple' : 'ph-arrows-out-simple'}
                size="bar"
                onTap={toggle}
            />
            {#if expanded && onMainMap}
                <RoundButton class="ui-pinned-button" accessibilityLabel={lc('show_on_map')} floating icon="ph-map-trifold" size="bar" onTap={onMainMap} />
            {/if}
            <slot name="buttons" />
        </stacklayout>
    </gridlayout>
    <gridlayout row={1} visibility={expanded ? 'collapse' : 'visible'}>
        <slot />
    </gridlayout>
</gridlayout>
