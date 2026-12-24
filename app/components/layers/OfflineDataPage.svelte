<script lang="ts">
    // The Offline data page of the layers sheet (COMPONENTS.md, "Sheet with pages"): rescan and change the folder, then the archives found, the world
    // ones and the regions, each with a switch.
    import { showError } from '@shared/utils/showError';
    import Chip from '~/components/ui/Chip.svelte';
    import PageHeader from '~/components/ui/PageHeader.svelte';
    import { sheetListPadding } from '~/components/ui/metrics';
    import { formatSize } from '~/helpers/formatter';
    import { lc } from '~/helpers/locale';
    import { localInventory } from '~/mapModules/CustomLayersModule';
    import { LOCAL_DATA_FOLDER_PICKABLE, pickLocalDataFolder } from '~/mapModules/localData/folder';
    import { disabledLocalData, setLocalDataEnabled } from '~/mapModules/localData/scan';
    import { getMapContext } from '~/mapModules/MapModule';
    import { getSavedMBTilesDir } from '~/utils/utils';
    import { fonts, windowInset } from '~/variables';
    import { ARCHIVE_ROLE_ICONS, archiveRoleLabel, archivesSummary } from './offlineData';

    export let back: () => void;

    const customLayers = getMapContext().mapModule('customLayers');
    let scanning = false;

    $: world = $localInventory?.world ?? [];
    $: regions = $localInventory?.regions ?? [];
    $: rows = [
        ...world.map((archive) => ({
            id: archive.id,
            section: 'world',
            icon: ARCHIVE_ROLE_ICONS[archive.role],
            title: archiveRoleLabel(archive.role),
            subtitle: `${archive.name} · ${formatSize(archive.size)}`
        })),
        ...regions.map((region) => ({ id: region.id, section: 'regions', icon: 'ph-map-trifold', title: region.name, subtitle: archivesSummary(region.archives) }))
    ];

    async function reload(folder?: string) {
        scanning = true;
        try {
            await customLayers.loadLocalData(folder);
        } finally {
            scanning = false;
        }
    }
    async function changeFolder() {
        try {
            const folder = await pickLocalDataFolder();
            if (folder) {
                await reload(folder);
            }
        } catch (error) {
            showError(error);
        }
    }
</script>

<gridlayout rows="auto,auto,*">
    <PageHeader onBack={back} subtitle={$localInventory?.folder ?? getSavedMBTilesDir()} title={lc('offline_data')} />
    <wraplayout class="layer-chips" row={1}>
        <Chip disabled={scanning} icon="ph-arrows-clockwise" label={lc('rescan')} onTap={() => reload()} />
        {#if LOCAL_DATA_FOLDER_PICKABLE}
            <Chip icon="ph-folder-open" label={lc('change_folder')} onTap={changeFolder} />
        {/if}
    </wraplayout>
    <scrollview id="scrollView" row={2}>
        <stacklayout paddingBottom={sheetListPadding($windowInset.bottom)}>
            {#if !rows.length}
                <label class="layer-empty" text={lc('offline_data_none')} />
            {/if}
            {#each rows as row, index (row.id)}
                {#if index === 0 || rows[index - 1].section !== row.section}
                    <label class="ui-sheet-label" text={lc(row.section)} />
                {/if}
                <!-- the row takes the tap: a switch tap would also reach it and toggle twice -->
                <gridlayout class="layer-archive" columns="auto,*,auto" on:tap={() => setLocalDataEnabled(row.id, $disabledLocalData.has(row.id))}>
                    <label class={$disabledLocalData.has(row.id) ? 'layer-archive-icon off' : 'layer-archive-icon'} fontFamily={$fonts.ph} text={row.icon} />
                    <stacklayout col={1} verticalAlignment="middle">
                        <label class={$disabledLocalData.has(row.id) ? 'layer-archive-title off' : 'layer-archive-title'} lineBreak="end" maxLines={1} text={row.title} />
                        <label class="layer-archive-subtitle" lineBreak="middle" maxLines={1} text={row.subtitle} />
                    </stacklayout>
                    <switch checked={!$disabledLocalData.has(row.id)} col={2} isUserInteractionEnabled={false} verticalAlignment="middle" />
                </gridlayout>
            {/each}
            {#if rows.length}
                <label class="layer-note" text={lc('offline_data_order')} textWrap={true} />
            {/if}
        </stacklayout>
    </scrollview>
</gridlayout>
