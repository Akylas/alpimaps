<script lang="ts">
    // The navigation rail, right of the map under the banner (MAP-AND-NAVIGATION.md, "Navigation"): the compass that turns with the map,
    // recenter (dimmed while the camera follows, with its pill once the user panned away) and the more menu.
    // Fixed slots: a button that has nothing to do dims, it never leaves, so the others never move.
    import { lc } from '@nativescript-community/l';
    import { showError } from '@shared/utils/showError';
    import { showSettingsSheet } from '~/components/ui/sheetOptions';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import Surface from '~/components/ui/Surface.svelte';
    import TextButton from '~/components/ui/TextButton.svelte';
    import type { MenuAction } from '~/components/ui/menuLayout';
    import { isEInk, isGlass } from '~/helpers/theme';
    import { recordingState } from '~/handlers/GeoHandler';
    import { getMapContext } from '~/mapModules/MapModule';
    import { userFollowStore } from '~/mapModules/UserLocationModule';
    import { navigationService } from '~/services/NavigationService';
    import { navigationDetour, navigationOriginalItem, navigationScale } from '~/stores/navigationStore';
    import { confirmStopNavigation } from '~/components/navigation/stopNavigation';
    import { showActionMenu, showSettings } from '~/utils/ui';
    import { colors, fonts } from '~/variables';
    import { get } from 'svelte/store';

    $: ({ colorPrimary } = $colors);

    /** the map's rotation, for the compass */
    export let rotation = 0;
    export let onCompass: () => void = null;

    // a reroute can be taken back for as long as it lasts, not just while a snack is on screen
    $: rerouted = !!$navigationDetour || !!$navigationOriginalItem;
    let menuOpen = false;

    function followUserAgain() {
        try {
            getMapContext().mapModule('userLocation').navigationMode = true;
        } catch (error) {
            showError(error);
        }
    }

    async function showNavigationSettings() {
        const component = (await import('~/components/navigation/NavigationSettings.svelte')).default;
        await showSettingsSheet({ view: component, disableDimBackground: true });
    }

    // dev only, so not translated: the simulator's own panel takes it from there
    async function toggleRouteSimulator() {
        const simulator = await import('~/services/RouteSimulator');
        if (get(simulator.routeSimulation)) {
            simulator.stopRouteSimulation();
        } else {
            simulator.startRouteSimulation();
        }
    }

    async function showMore(event) {
        try {
            const recording = $recordingState !== null;
            const actions: MenuAction[] = [
                ...(rerouted ? [{ id: 'undo_reroute', name: lc('undo_reroute'), icon: 'ph-arrow-counter-clockwise' }] : []),
                { id: 'record_track', name: lc(recording ? 'navigation_stop_record_track' : 'navigation_record_track'), icon: recording ? 'ph-stop-circle' : 'ph-record' },
                { id: 'settings', name: lc('navigation_settings'), icon: 'ph-sliders-horizontal' },
                { id: 'app_settings', name: lc('settings'), icon: 'ph-gear' },
                ...(PRODUCTION ? [] : [{ id: 'simulator', name: 'Route simulator', icon: 'ph-fast-forward' }]),
                { id: 'stop', name: lc('stop_navigation'), icon: 'ph-x', danger: true }
            ];
            menuOpen = true;
            const action = await showActionMenu({ actions }, { anchor: event.object });
            menuOpen = false;
            if (action?.id === 'undo_reroute') {
                navigationService.undoReroute();
            } else if (action?.id === 'record_track') {
                await navigationService.setRecordTrack(!recording);
            } else if (action?.id === 'settings') {
                await showNavigationSettings();
            } else if (action?.id === 'app_settings') {
                await showSettings();
            } else if (action?.id === 'simulator') {
                await toggleRouteSimulator();
            } else if (action?.id === 'stop') {
                await confirmStopNavigation();
            }
        } catch (error) {
            menuOpen = false;
            showError(error);
        }
    }
</script>

<!-- the navigation scale grows the rail from its top right corner; the shadows and the glass lift are drawn outside the buttons -->
<stacklayout clipToBounds={false} originX={1} originY={0} scaleX={$navigationScale} scaleY={$navigationScale} {...$$restProps}>
    <!-- the needle of the glyph points north-east at rest: -45 sets it to the map's north -->
    <RoundButton
        accessibilityLabel={lc('compass')}
        color={isEInk ? null : colorPrimary}
        floating={true}
        horizontalAlignment="right"
        icon="phf-compass"
        iconFontFamily={$fonts.phf}
        marginBottom={8}
        onTap={() => onCompass?.()}
        rotation={rotation - 45}
        size="map" />
    <stacklayout clipToBounds={false} horizontalAlignment="right" marginBottom={8} orientation="horizontal">
        <!-- panned away: the word beside the button says what it does. iOS 26: the surface is the glass button, the label takes no touch -->
        <Surface
            class="ui-status-pill"
            columns="auto"
            interactive={true}
            kind="floating"
            marginRight={8}
            onTap={followUserAgain}
            shape="capsule"
            verticalAlignment="middle"
            visibility={$userFollowStore ? 'collapse' : 'visible'}>
            {#if __ANDROID__}
                <TextButton class="ui-status-pill-text" text={lc('recenter_navigation')} onTap={followUserAgain} />
            {:else}
                <label class="ui-status-pill-text" isUserInteractionEnabled={!(__IOS__ && isGlass)} text={lc('recenter_navigation')} on:tap={() => !(__IOS__ && isGlass) && followUserAgain()} />
            {/if}
        </Surface>
        <RoundButton accessibilityLabel={lc('recenter_navigation')} disabled={$userFollowStore} floating={true} icon="ph-crosshair" onTap={followUserAgain} size="map" />
    </stacklayout>
    <RoundButton accessibilityLabel={lc('more')} floating={true} horizontalAlignment="right" icon="ph-dots-three-vertical" onTap={showMore} selected={menuOpen} size="map" />
</stacklayout>
