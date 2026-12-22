<script context="module" lang="ts">
    import { closePopover } from '@nativescript-community/ui-popover/svelte';
    import PanelPopover from '~/components/common/PanelPopover.svelte';
    import Button from '~/components/ui/Button.svelte';
    import QuickToggles from '~/components/ui/QuickToggles.svelte';
    import FollowingRow from '~/features/trains/FollowingRow.svelte';
    import { showTransitSheet } from '~/features/trains/showTransitSheet';
    import { getMapContext } from '~/mapModules/MapModule';
    import { hideTransitLines, setTransitModeShown, showTransitLines, shownTransitModes, showingTransitLines } from '~/features/trains/transitLines';
    import type { TransitMode } from '~/features/trains/transitLinesData';
    import { lc } from '~/helpers/locale';
</script>

<script lang="ts">
    // COMPONENTS / MAP-AND-NAVIGATION "Transit lines popover": the action is a button, the four modes are toggle tiles
    const modes: { title: string; icon: string; mode: TransitMode }[] = [
        { title: lc('transit_tile_tram'), icon: 'ph-tram', mode: 'tram' },
        { title: lc('transit_tile_bus'), icon: 'ph-bus', mode: 'bus' },
        { title: lc('transit_tile_metro'), icon: 'ph-subway', mode: 'subway' },
        { title: lc('transit_tile_rer'), icon: 'ph-train-regional', mode: 'rail' }
    ];

    $: toggles = modes.map(({ icon, mode, title }) => {
        const on = $shownTransitModes.includes(mode);
        return { id: mode, icon, title, on, onToggle: () => setTransitModeShown(mode, !on) };
    });

    function onAction(action: () => void) {
        closePopover();
        action();
    }
</script>

<PanelPopover columns="auto">
    <stacklayout padding="12" width="292">
        <FollowingRow margin="0 0 8 0" onTap={() => onAction(() => showTransitSheet({ id: 'followed' }, getMapContext().getMainPage()))} />
        <gridlayout columns={$showingTransitLines ? '*,auto' : '*'}>
            <Button horizontalAlignment="stretch" icon="ph-magnifying-glass" label={lc('transit_lines_here')} onTap={() => onAction(showTransitLines)} />
            {#if $showingTransitLines}
                <!-- the button keeps its place (it searches again here), Hide sits beside it -->
                <Button col={1} icon="ph-eye-slash" kind="tonal" label={lc('hide')} onTap={() => onAction(hideTransitLines)} />
            {/if}
        </gridlayout>
        <label class="ui-sheet-label" padding="12 4 4 4" text={lc('transit_show_on_map')} />
        <QuickToggles {toggles} />
    </stacklayout>
</PanelPopover>
