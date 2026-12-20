import type { PageSpec } from '~/components/ui/pageSlide';
import type { StopLine } from '~/features/trains/lines';
import { getMapContext } from '~/mapModules/MapModule';
import { setFocusInset } from '~/mapModules/focusInsets';
import type { MapPos } from '~/utils/geo';
import { screenHeightDips } from '~/variables';

/** The transit sheets share one height, a part of the screen: the rest is the live map. */
export const TRANSIT_SHEET_HEIGHT_RATIO = 0.6;

/** The sheet covers the bottom of the map: fits keep above it until the returned function is called. */
export function reserveTransitSheetRoom() {
    setFocusInset('transitSheet', { bottom: Math.round(screenHeightDips * TRANSIT_SHEET_HEIGHT_RATIO) });
    return () => setFocusInset('transitSheet', null);
}

/** The part of the map the user sees: what the sheet covers is left out. */
export function visibleMapScreen() {
    const { height, left, top, width } = getMapContext().getMapViewPort();
    return { min: { x: left, y: top }, max: { x: left + width, y: top + height } };
}

/** A page of the transit sheet (`TransitPagesSheet.svelte` says what each takes). */
export type TransitPage = PageSpec &
    (
        | { id: 'stop'; name: string; position: MapPos }
        | { id: 'station'; name: string; position: MapPos; arrivals?: boolean }
        | { id: 'line'; line: StopLine; directionIndex?: number; position?: MapPos }
        | { id: 'timetable'; line: StopLine; directionIndex?: number; position?: MapPos; stopId?: string; stopName?: string }
        | { id: 'followed'; open?: string }
        | { id: 'followedTrain'; followId: string }
    );
