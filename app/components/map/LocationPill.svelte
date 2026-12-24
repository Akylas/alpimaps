<script lang="ts">
    // Says what the locate button is doing, beside it: the fix is awaited, or watching just started. It folds
    // away a few seconds later: the fill of the button stays, so colour is never the only signal.
    import { Color } from '@nativescript/core';
    import { onMount } from 'svelte';
    import Surface from '~/components/ui/Surface.svelte';
    import { formatDistance } from '~/helpers/formatter';
    import { lc } from '~/helpers/locale';
    import { queryingLocation, userAccuracy, watchingLocation } from '~/stores/mapStore';
    import { isEInk } from '~/helpers/theme';
    import { colors } from '~/variables';
    import { accuracyText, pillMode } from './pillState';

    const SETTLE_DELAY = 4000;

    let settled = false;
    let timer: ReturnType<typeof setTimeout>;
    onMount(() => {
        const unsubscribe = watchingLocation.subscribe((watching) => {
            clearTimeout(timer);
            settled = !watching;
            if (watching) {
                timer = setTimeout(() => (settled = true), SETTLE_DELAY);
            }
        });
        return () => {
            unsubscribe();
            clearTimeout(timer);
        };
    });

    // the halo of the dot is the accent at a quarter: e-ink has no alpha, its css gives a grey
    $: haloProps = isEInk ? {} : { backgroundColor: new Color($colors.colorPrimary).setAlpha(64).hex };
    $: mode = pillMode($queryingLocation, $watchingLocation, settled);
    $: text = mode ? [lc(mode === 'locating' ? 'locating_status' : 'following_status'), accuracyText($userAccuracy, formatDistance)].filter(Boolean).join(' ') : '';
</script>

<Surface class="ui-status-pill" kind="floating" shape="capsule" visibility={mode ? 'visible' : 'collapse'} {...$$restProps}>
    <gridlayout columns="auto,auto">
        <gridlayout class="map-pill-halo" {...haloProps}>
            <gridlayout class="map-pill-dot" />
        </gridlayout>
        <label class="ui-status-pill-text" col={1} {text} />
    </gridlayout>
</Surface>
