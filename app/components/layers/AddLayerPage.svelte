<script lang="ts">
    // The Add a layer page of the layers sheet (COMPONENTS.md, "Sheet with pages"): the sources a layer can be made of, searched by name, with their
    // thumbnail. The ones already in the stack are dimmed and marked. Picking one adds it and slides back. The same page picks the source of an
    // imagery (the hybrid map's, or the peak finder's): the one in use is ringed and ticked, and picking it again changes nothing.
    import { Template } from '@nativescript-community/svelte-native/components';
    import { showError } from '@shared/utils/showError';
    import { onMount } from 'svelte';
    import PageHeader from '~/components/ui/PageHeader.svelte';
    import SearchField from '~/components/ui/SearchField.svelte';
    import { sheetListPadding } from '~/components/ui/metrics';
    import { lc } from '~/helpers/locale';
    import { getMapContext } from '~/mapModules/MapModule';
    import { fonts, windowInset } from '~/variables';
    import { type SourceChoice, filterChoices } from './addLayer';

    /** a layer of the stack, or the source of the hybrid imagery or of the peak finder's */
    export let mode: 'layer' | 'hybrid' | 'panorama' = 'layer';
    export let back: () => void;

    const customLayers = getMapContext().mapModule('customLayers');
    let choices: SourceChoice[] = [];
    let query = '';
    $: shown = filterChoices(choices, query);
    $: current = choices.find((choice) => choice.current);

    onMount(async () => {
        try {
            choices = mode === 'layer' ? await customLayers.getAddableSources() : await customLayers.getImagerySources(customLayers.currentImagerySource(mode === 'panorama'));
        } catch (error) {
            showError(error);
        }
    });

    async function pick(choice: SourceChoice) {
        if (choice.added) {
            return;
        }
        back();
        try {
            if (mode === 'layer') {
                await customLayers.addSourceFromProvider(choice.provider);
            } else {
                await customLayers.setImagerySource(choice.provider, mode === 'panorama');
            }
        } catch (error) {
            showError(error);
        }
    }

    $: title = mode === 'layer' ? lc('add_layer') : lc(mode === 'panorama' ? 'peak_finder_source' : 'hybrid_imagery');
    $: subtitle = mode === 'layer' ? lc('add_layer_marked') : current?.title;
</script>

<gridlayout rows="auto,auto,*">
    <PageHeader onBack={back} {subtitle} {title} />
    <SearchField class="layer-search" hint={lc('search_source')} onChange={(text) => (query = text)} row={1} />
    <collectionview id="collectionView" items={shown} paddingBottom={sheetListPadding($windowInset.bottom)} row={2} rowHeight={64}>
        <Template let:item>
            <gridlayout class={item.added ? 'layer-choice added' : item.current ? 'layer-choice current' : 'layer-choice'} columns="auto,*,auto" on:tap={() => pick(item)}>
                <!-- a map glyph stands in when there is no preview -->
                <gridlayout class="layer-thumb">
                    <label class="layer-thumb-icon" fontFamily={$fonts.ph} text="ph-map-trifold" />
                    <image headers={item.imageHeaders} src={item.image} stretch="aspectFill" visibility={item.image ? 'visible' : 'collapse'} />
                </gridlayout>
                <stacklayout col={1} verticalAlignment="middle">
                    <label class="layer-choice-title" lineBreak="end" maxLines={1} text={item.title} />
                    <label class="layer-choice-subtitle" lineBreak="end" maxLines={1} text={item.subtitle} visibility={item.subtitle ? 'visible' : 'collapse'} />
                </stacklayout>
                <!-- what a source is for this page: added (marked), in use (ticked), or one to add -->
                <label class="layer-choice-added" col={2} visibility={item.added ? 'visible' : 'collapse'}>
                    <span fontFamily={$fonts.ph} text="ph-check " />
                    <span text={lc('added')} />
                </label>
                <label
                    class={mode === 'layer' ? 'layer-choice-mark plus' : 'layer-choice-mark'}
                    col={2}
                    fontFamily={$fonts.ph}
                    text={item.current ? 'ph-check-circle' : mode === 'layer' ? 'ph-plus' : ''}
                    visibility={item.added ? 'collapse' : 'visible'}
                />
            </gridlayout>
        </Template>
    </collectionview>
</gridlayout>
