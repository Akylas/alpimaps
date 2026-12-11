import { HorizontalPosition, VerticalPosition } from '@nativescript-community/ui-popover';
import { showPopover } from '@nativescript-community/ui-popover/svelte';
import type { View } from '@nativescript/core';

/** The lines' buttons and the mode to draw, over the map's bar. */
export async function showTransitLinesPopover(anchor: View) {
    const component = (await import('~/features/trains/TransitLinesPopover.svelte')).default;
    await showPopover({ view: component, anchor, vertPos: VerticalPosition.ALIGN_TOP, horizPos: HorizontalPosition.RIGHT });
}
