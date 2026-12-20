import { closeBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte';
import { showError } from '@shared/utils/showError';
import { navigate } from '@shared/utils/svelte/ui';
import { showTransitSheet } from '~/features/trains/showTransitSheet';
import type { TransitousStopTime } from '~/features/trains/TransitousService';
import { lc } from '~/helpers/locale';
import { formatter } from '~/mapModules/ItemFormatter';
import { getMapContext } from '~/mapModules/MapModule';
import { registerMapFeature } from '~/mapModules/mapFeatures';
import type { IItem } from '~/models/Item';
import type { MapPos } from '~/utils/geo';

const RAIL_STATION_VALUES = ['station', 'halt'];

/** vector tiles say class/subclass, the geocoders osm_key/osm_value */
function itemIsRailStation(item: IItem) {
    const props = item.properties;
    return (props?.class === 'railway' && RAIL_STATION_VALUES.includes(props.subclass)) || (props?.osm_key === 'railway' && RAIL_STATION_VALUES.includes(props.osm_value));
}

async function showItemRailStation(item: IItem) {
    try {
        if (item.geometry.type === 'Point') {
            const [lon, lat] = item.geometry.coordinates;
            await showTransitSheet({ id: 'station', name: formatter.getItemName(item), position: { lat, lon } }, getMapContext().getMainPage());
        }
    } catch (err) {
        showError(err);
    }
}

/**
 * A train picked on a board, as a page of its own with a map. The board's sheet closes for it and comes back, on the same tab, when the page is left.
 * `arrivals`: it was picked on the arrivals, it is followed to that station.
 */
export async function showRailTrip(stopTime: TransitousStopTime, { arrivals, position, stationName }: { arrivals: boolean; position: MapPos; stationName: string }) {
    try {
        const TrainPage = (await import('~/features/trains/TrainPage.svelte')).default;
        closeBottomSheet();
        navigate({
            page: TrainPage,
            props: { tripId: stopTime.tripId, stopTime, arrivals, onLeave: () => showTransitSheet({ id: 'station', name: stationName, position, arrivals }, getMapContext().getMainPage()) }
        });
    } catch (err) {
        showError(err);
    }
}

registerMapFeature({
    id: 'rail',
    showsItemButtons: itemIsRailStation,
    // the next trains of a station, then adding it
    leadingActions: (item) => (itemIsRailStation(item) ? ['rail', 'save'] : []),
    itemActions: (item) =>
        itemIsRailStation(item) ? [{ id: 'rail', text: 'mdi-train', tooltip: lc('rail_station_infos'), order: 110, leavesSearch: false, onTap: () => showItemRailStation(item) }] : []
});
