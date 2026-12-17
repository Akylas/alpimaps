import { showSettingsSheet } from '~/components/ui/sheetOptions';
import type { SourceItem } from '~/mapModules/CustomLayersModule';

/** Opens the layers sheet: on the layers, or on the settings of `item`. */
export async function showLayersSheet(item?: SourceItem) {
    const LayersSheet = (await import('./LayersSheet.svelte')).default;
    // one detent, the height of the sheet; no dim, the map stays live under the sliders and a tap on it closes the sheet
    return showSettingsSheet({
        view: LayersSheet,
        props: { item },
        detents: ['content'],
        skipCollapsedState: undefined,
        disableDimBackground: true,
        dismissOnBackgroundTap: true,
        trackingScrollView: 'collectionView'
    });
}
