<script lang="ts">
    // the realistic look's imagery: tap to pick the provider, the button opens its layer options
    import { closeBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte';
    import { showError } from '@shared/utils/showError';
    import { showLayersSheet } from '~/components/layers/showLayersSheet';
    import { classes } from '~/components/ui/classes';
    import RoundButton from '~/components/ui/RoundButton.svelte';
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
            closeBottomSheet();
            // the peak finder's own sheet is the one being closed: iOS presents one sheet at a time
            setTimeout(() => showLayersSheet(item), __IOS__ ? 500 : 0);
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
    <RoundButton col={2} disabled={!$panoramaImagery} icon="ph-sliders-horizontal" onTap={showOptions} plain={true} size="bar" />
</gridlayout>
