import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
import type { Page } from '@nativescript/core';
import { showSettingsSheet } from '~/components/ui/sheetOptions';
import type { TransitPage } from '~/features/trains/transitSheet';

type SheetOptions = Parameters<typeof showSettingsSheet>[0];

/** One detent, the height of the sheet; no dim, the map stays live under it and a tap on it closes the sheet. `parent`: the page to show it over, the one on top when missing. */
export function showTransitSheetView(view: SheetOptions['view'], props: Record<string, unknown>, parent?: NativeViewElementNode<Page>) {
    return showSettingsSheet({
        ...(parent ? { parent } : {}),
        view,
        props,
        detents: ['content'],
        skipCollapsedState: undefined,
        disableDimBackground: true,
        dismissOnBackgroundTap: true,
        trackingScrollView: 'scrollView'
    });
}

/** Opens the transit sheet on `root`: a stop, a station, or a line. */
export async function showTransitSheet(root: TransitPage, parent?: NativeViewElementNode<Page>) {
    const TransitSheet = (await import('./TransitPagesSheet.svelte')).default;
    return showTransitSheetView(TransitSheet, { root }, parent);
}
