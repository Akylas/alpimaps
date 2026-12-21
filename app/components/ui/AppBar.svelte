<script lang="ts">
    // The system bar of a page (an `<AppPage>` child): the title, the back arrow where the system has none (Android), the actions as `<AppBarItem>`
    // in the default slot. What differs between the platforms is decided here, so a page says only what it has.
    // `searchable`: the search of the bar (iOS puts its field in the bottom toolbar). `translucent`: the content scrolls under the bar (iOS).
    // `onClose`: a mode to leave (a selection): Android turns the back arrow into a cross, iOS adds a cross at the right.
    import { goBack } from '@shared/utils/svelte/ui';
    import { lc } from '~/helpers/locale';

    export let title: string = null;
    export let searchable = false;
    export let translucent = false;
    export let onBack: () => void = goBack;
    export let onClose: () => void = null;
    export let onSearch: (text: string) => void = null;
    export let onSearchCancel: () => void = null;
</script>

<appBar
    bottomItems={__IOS__ && searchable ? [{ search: true }] : null}
    searchPlacement="integrated"
    {searchable}
    {title}
    translucent={__IOS__ && translucent}
    {...$$restProps}
    on:searchChange={(event) => onSearch?.(event.text)}
    on:searchCancel={() => onSearchCancel?.()}>
    {#if __ANDROID__}
        <navigationButton icon={onClose ? 'res://ph_x' : 'res://ph_arrow_left'} text={lc(onClose ? 'close' : 'back')} on:tap={() => (onClose ?? onBack)()} />
    {:else if onClose}
        <appBarItem icon="res://ph_x" ios.position="right" text={lc('close')} on:tap={() => onClose()} />
    {/if}
    <slot />
</appBar>
