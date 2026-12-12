import { get } from 'svelte/store';
import { closeBottomSheet, showBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte';
import { showError } from '@shared/utils/showError';
import { TRANSIT_SHEET_DETENTS } from '~/features/trains/transitSheet';
import type { TransitousLeg, TransitousStopTime } from '~/features/trains/TransitousService';
import { transitousService } from '~/features/trains/TransitousService';
import { departureItinerary, followIdOf, itineraryFollowId } from '~/features/trains/trainFollow';
import { lc } from '~/helpers/locale';
import { formatter } from '~/mapModules/ItemFormatter';
import { getMapContext } from '~/mapModules/MapModule';
import { registerMapFeature } from '~/mapModules/mapFeatures';
import type { IItem } from '~/models/Item';
import { decompress } from '~/services/NetworkService';
import { showSnack } from '~/utils/ui';

const RAIL_STATION_VALUES = ['station', 'halt'];

/** vector tiles say class/subclass, the geocoders osm_key/osm_value */
function itemIsRailStation(item: IItem) {
    const props = item.properties;
    return (props?.class === 'railway' && RAIL_STATION_VALUES.includes(props.subclass)) || (props?.osm_key === 'railway' && RAIL_STATION_VALUES.includes(props.osm_value));
}

async function showItemRailStation(item: IItem) {
    try {
        const RailStationBottomSheet = (await import('~/features/trains/RailStationBottomSheet.svelte')).default;
        if (item.geometry.type === 'Point') {
            const [lon, lat] = item.geometry.coordinates;
            await showBottomSheet({
                parent: getMapContext().getMainPage(),
                trackingScrollView: 'scrollView',
                detents: TRANSIT_SHEET_DETENTS,
                initialDetentIndex: 0,
                view: RailStationBottomSheet,
                props: { name: formatter.getItemName(item), position: { lat, lon } }
            });
        }
    } catch (err) {
        showError(err);
    }
}

/** the train selected on the map: what following it needs, as the board it was picked from showed it */
let shownTrip: { stopTime: TransitousStopTime; trip: TransitousLeg; arrivals: boolean; stationName: string } | null = null;

const isRailTrip = (item: IItem) => !!shownTrip && !!item?.properties?.railTrip;

/** a train's whole path, selected on the map: it is not a route to go along, so only following it is offered */
export async function showRailTrip(stopTime: TransitousStopTime, { arrivals, stationName }: { arrivals: boolean; stationName: string }) {
    try {
        const leg = await transitousService.getTrip(stopTime.tripId);
        if (!leg?.legGeometry) {
            return;
        }
        const coordinates = decompress(leg.legGeometry.points, leg.legGeometry.precision ?? 6).map(({ lat, lon }) => [lon, lat]);
        closeBottomSheet();
        shownTrip = { stopTime, trip: leg, arrivals, stationName };
        await getMapContext().selectItem({
            item: {
                geometry: { type: 'LineString', coordinates },
                properties: {
                    class: 'railway',
                    railTrip: true,
                    name: [leg.displayName, leg.tripTo?.name].filter(Boolean).join(' → '),
                    subtitle: leg.agencyName,
                    color: leg.routeColor ? `#${leg.routeColor}` : undefined
                },
                route: { osmid: leg.tripId, type: 'rail' }
            },
            isFeatureInteresting: true,
            showButtons: true
        });
    } catch (err) {
        showError(err);
    }
}

/** an arrival is followed to the station it was picked at, a departure from there to the train's terminus */
async function toggleFollowShownTrip() {
    try {
        const { stopTime, trip, arrivals, stationName } = shownTrip;
        const { trainFollowService } = await import('~/features/trains/TrainFollowService');
        const itinerary = arrivals ? undefined : departureItinerary(trip, stopTime.place);
        const id = arrivals ? followIdOf(stopTime) : itineraryFollowId(itinerary);
        if (get(trainFollowService.followedIds).includes(id)) {
            trainFollowService.unfollow(id);
            showSnack({ message: lc('train_unfollowed') });
            return;
        }
        const title = `${stopTime.place.name} → ${trip.to.name}`;
        const result = await (arrivals ? trainFollowService.followArrival(stopTime, stationName) : trainFollowService.followItinerary(itinerary, title));
        showSnack({ message: lc(result === 'full' ? 'train_follow_limit' : 'train_followed') });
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

registerMapFeature({
    id: 'railTrip',
    // android only: the widget and notifications that follow a train are
    enabled: () => __ANDROID__,
    claimsItem: isRailTrip,
    leadingActions: (item) => (isRailTrip(item) ? ['rail_trip_follow'] : []),
    itemActions: (item) =>
        isRailTrip(item) ? [{ id: 'rail_trip_follow', text: 'mdi-bell-plus-outline', tooltip: lc('train_follow'), order: 10, main: true, leavesSearch: false, onTap: toggleFollowShownTrip }] : []
});
