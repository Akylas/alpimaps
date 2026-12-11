import type { Page } from '@nativescript/core';
import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
import { showBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte';
import { showError } from '@shared/utils/showError';
import { TRANSIT_SHEET_DETENTS } from '~/features/trains/transitSheet';
import { lc } from '~/helpers/locale';
import { formatter } from '~/mapModules/ItemFormatter';
import { getMapContext } from '~/mapModules/MapModule';
import { registerMapFeature } from '~/mapModules/mapFeatures';
import type { IItem } from '~/models/Item';
import type { MapPos } from '~/utils/geo';

const METRO_VALUES = ['subway', 'subway_entrance'];

function itemIsMetroStop(item: IItem) {
    const props = item.properties;
    return METRO_VALUES.includes(props?.subclass) || (props?.osm_key === 'railway' && METRO_VALUES.includes(props.osm_value));
}

/** Bus, tram and metro stops. Vector tiles say class/subclass, the geocoders osm_key/osm_value. */
export function itemIsTransitStop(item: IItem) {
    return !item.route && (item.properties?.class === 'bus' || item.properties?.subclass === 'tram_stop' || itemIsMetroStop(item));
}

export function stopIcon(item: IItem) {
    return itemIsMetroStop(item) ? 'mdi-subway-variant' : 'mdi-bus';
}

/** The lines of a stop, each with its stops and timesheet; `parent`: the page to show it over, the one on top when missing. */
export async function showStopLines(name: string, position: MapPos, parent?: NativeViewElementNode<Page>) {
    try {
        const StopLinesBottomSheet = (await import('~/features/trains/StopLinesBottomSheet.svelte')).default;
        await showBottomSheet({
            ...(parent ? { parent } : {}),
            trackingScrollView: 'scrollView',
            detents: TRANSIT_SHEET_DETENTS,
            initialDetentIndex: 0,
            view: StopLinesBottomSheet,
            props: { name, position }
        });
    } catch (error) {
        showError(error);
    }
}

function showItemStopLines(item: IItem) {
    if (item.geometry.type === 'Point') {
        const [lon, lat] = item.geometry.coordinates;
        return showStopLines(formatter.getItemName(item), { lat, lon }, getMapContext().getMainPage());
    }
}

registerMapFeature({
    id: 'stop',
    showsItemButtons: itemIsTransitStop,
    // the lines of a stop, then adding it
    leadingActions: (item) => (itemIsTransitStop(item) ? ['transit', 'save'] : []),
    itemActions: (item) =>
        itemIsTransitStop(item) ? [{ id: 'transit', text: stopIcon(item), tooltip: lc('bus_stop_infos'), order: 100, leavesSearch: false, onTap: () => showItemStopLines(item) }] : []
});
