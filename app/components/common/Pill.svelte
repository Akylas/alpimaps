<script lang="ts">
    // the sky toggle as a pill: outlined, tonal when selected, filled for a view's one main action. The button of the
    // design: kept for its callers, who pick `primary`, `selected` and `danger` rather than a kind
    import { createEventDispatcher } from '@shared/utils/svelte/ui';
    import Button from '~/components/ui/Button.svelte';
    import { fonts } from '~/variables';
    import type { ButtonKind } from '~/components/ui/classes';

    export let icon: string = null;
    export let iconFontFamily: string = null;
    export let label: string = null;
    export let selected = false;
    export let primary = false;
    export let danger = false;
    /** Overrides the content colour, eg a setting's strength. */
    export let color: string = null;

    let kind: ButtonKind;
    // the callers listen with `on:tap`: a native event cannot be forwarded with a bare `on:tap`, the dispatcher can
    const dispatch = createEventDispatcher();

    $: kind = primary ? 'filled' : danger ? 'danger' : selected ? 'tonal' : 'outline';
</script>

<Button
    check={true}
    {color}
    {icon}
    iconFontFamily={iconFontFamily ?? $fonts.mdi}
    {kind}
    {label}
    {selected}
    {...$$restProps}
    onLongPress={(event) => dispatch('longPress', event)}
    onTap={(event) => dispatch('tap', event)} />
