<script context="module" lang="ts">
    import { closePopover } from '@nativescript-community/ui-popover/svelte';
    import PanelPopover from '~/components/common/PanelPopover.svelte';
    import ListItemAutoSize from '~/components/common/ListItemAutoSize.svelte';
    import SettingsCheckbox from '~/components/settings/SettingsCheckbox.svelte';
    import { hideTransitLines, setTransitModeShown, showTransitLines, shownTransitModes, showingTransitLines } from '~/features/trains/transitLines';
    import type { TransitMode } from '~/features/trains/transitLinesData';
    import { lc } from '~/helpers/locale';
</script>

<script lang="ts">
    const modes: { title: string; mode: TransitMode }[] = [
        { title: lc('tram'), mode: 'tram' },
        { title: lc('bus'), mode: 'bus' },
        { title: lc('underground'), mode: 'subway' },
        { title: lc('regional_trains'), mode: 'rail' }
    ];

    function onAction(action: () => void) {
        closePopover();
        action();
    }
</script>

<PanelPopover columns="auto">
    <stacklayout width="auto">
        <ListItemAutoSize fontSize={16} item={{ title: lc('transit_lines_here') }} leftIcon="mdi-map-search-outline" on:tap={() => onAction(showTransitLines)} />
        {#if $showingTransitLines}
            <ListItemAutoSize fontSize={16} item={{ title: lc('hide_transit_lines') }} leftIcon="mdi-eye-off-outline" on:tap={() => onAction(hideTransitLines)} />
        {/if}
        {#each modes as { mode, title }}
            <SettingsCheckbox
                checkboxProps={{ col: 0, margin: 0, id: title, isUserInteractionEnabled: false }}
                columns="auto,*"
                fontSize={16}
                item={{ value: $shownTransitModes.includes(mode), title, mode }}
                mainCol={1}
                on:tap={() => setTransitModeShown(mode, !$shownTransitModes.includes(mode))} />
        {/each}
    </stacklayout>
</PanelPopover>
