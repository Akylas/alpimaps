<script lang="ts">
    // the realistic look's imagery: tap to pick the provider, the button opens its layer options
    import { closeBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte';
    import { showError } from '@shared/utils/showError';
    import { showLayersSheet } from '~/components/layers/showLayersSheet';
    import { classes } from '~/components/ui/classes';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import { lc } from '~/helpers/locale';
    import { panoramaImagery } from '~/mapModules/CustomLayersModule';
    import { getMapContext } from '~/mapModules/MapModule';
    import { peakFinderSource } from '~/stores/terrainStore';
    import { fonts } from '~/variables';

    export let title: string;
    export let description: string = null;
    let className: string = null;
    export { className as class };

    async function pickSource() {
        try {
            await getMapContext().mapModule('customLayers').pickPanoramaSource();
        } catch (error) {
            showError(error);
        }
    }

    async function showOptions() {
        try {
            const item = $panoramaImagery;
            if (!item) {
                return;
            }
            // the peak finder's own sheet is the one being closed: iOS presents one sheet at a time
            await closeBottomSheet();
            await showLayersSheet(item);
        } catch (error) {
            showError(error);
        }
    }
</script>

<gridlayout class={classes('ui-srow', className)} columns="*,auto,auto" {...$$restProps} on:tap={pickSource}>
    <stacklayout verticalAlignment="middle">
        <label class="ui-srow-title" text={title} />
        <label class="ui-srow-description" text={description ?? ''} textWrap={true} visibility={description ? 'visible' : 'collapse'} />
    </stacklayout>
    <label class="ui-srow-value" col={1}>
        <span text={$peakFinderSource ?? ''} />
        <span fontFamily={$fonts.ph} text=" ph-caret-down" />
    </label>
    <RoundButton accessibilityLabel={lc('settings')} col={2} disabled={!$panoramaImagery} icon="ph-sliders-horizontal" onTap={showOptions} plain={true} size="bar" />
</gridlayout>
