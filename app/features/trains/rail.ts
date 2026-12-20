import { get } from 'svelte/store';
import { closeBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte';
import { showError } from '@shared/utils/showError';
import { clearItineraryLayer, showItineraryOnMap } from '~/features/trains/itinerary';
import { clearLineOnMap, showStopsOnMap } from '~/features/trains/lineOnMap';
import { stopsOfLeg } from '~/features/trains/livePosition';
import { showTransitSheet } from '~/features/trains/showTransitSheet';
import type { TransitousLeg, TransitousStopTime } from '~/features/trains/TransitousService';
import { transitousService } from '~/features/trains/TransitousService';
import { departureItinerary, followIdOf, itineraryFollowId } from '~/features/trains/trainFollow';
import { trainFollowSupported } from '~/features/trains/trainFollowSupported';
import { lc } from '~/helpers/locale';
import { formatter } from '~/mapModules/ItemFormatter';
import { getMapContext } from '~/mapModules/MapModule';
import { registerMapFeature } from '~/mapModules/mapFeatures';
import { registerMapModule } from '~/mapModules/registry';
import type { IItem } from '~/models/Item';
import { decompress } from '~/services/NetworkService';
import type { MapPos } from '~/utils/geo';
import { showSnack } from '~/utils/ui/index.common';

const RAIL_STATION_VALUES = ['station', 'halt'];
const TRIP_LAYER_OWNER = 'railTrip';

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

/** the train selected on the map: what following it needs, as the board it was picked from showed it */
let shownTrip: { stopTime: TransitousStopTime; trip: TransitousLeg; arrivals: boolean; stationName: string; position: MapPos } | null = null;

const isRailTrip = (item: IItem) => !!shownTrip && !!item?.properties?.railTrip;

/** a train's whole path, drawn and selected on the map: it is not a route to go along, so only coming back to the board and following it are offered */
export async function showRailTrip(stopTime: TransitousStopTime, { arrivals, stationName, position }: { arrivals: boolean; stationName: string; position: MapPos }) {
    try {
        const leg = await transitousService.getTrip(stopTime.tripId);
        if (!leg?.legGeometry) {
            return;
        }
        const coordinates = decompress(leg.legGeometry.points, leg.legGeometry.precision ?? 6).map(({ lat, lon }) => [lon, lat]);
        closeBottomSheet();
        shownTrip = { stopTime, trip: leg, arrivals, stationName, position };
        // the drawn path keeps the train's colour; the selected item below is what the sheet shows
        showItineraryOnMap({ startTime: leg.startTime, endTime: leg.endTime, duration: leg.duration, transfers: 0, legs: [leg] }, { fit: false, owner: TRIP_LAYER_OWNER });
        const item: IItem = {
            geometry: { type: 'LineString', coordinates },
            properties: {
                class: 'railway',
                railTrip: true,
                name: [leg.displayName, leg.tripTo?.name].filter(Boolean).join(' → '),
                subtitle: leg.agencyName,
                color: leg.routeColor ? `#${leg.routeColor}` : undefined
            },
            route: { osmid: leg.tripId, type: 'rail' }
        };
        const mapContext = getMapContext();
        await mapContext.selectItem({ item, isFeatureInteresting: true, showButtons: true });
        // the sheet is not up yet: the fit follows it
        mapContext.zoomToItem({ item, followInsets: true });
        // the stops of the train, over its path: drawn last, the sheet that closed took what the transit sheets draw with it
        showStopsOnMap(
            stopsOfLeg(leg).map((stop, index) => ({ id: `${leg.tripId}:${index}`, name: stop.name, lat: stop.lat, lon: stop.lon })),
            leg.routeColor ? `#${leg.routeColor}` : undefined
        );
    } catch (err) {
        showError(err);
    }
}

/** the board the train was picked from, as it was: same station, same tab */
async function backToStation() {
    try {
        const { arrivals, position, stationName } = shownTrip;
        const mapContext = getMapContext();
        mapContext.unselectItem();
        await showTransitSheet({ id: 'station', name: stationName, position, arrivals }, mapContext.getMainPage());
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

// another item, or none: the path drawn for the train goes
registerMapModule('railTrip', {
    onSelectedItem: (item) => {
        if (!isRailTrip(item)) {
            // the stops are the train's: those of a line page are the page's
            if (shownTrip) {
                clearLineOnMap();
            }
            shownTrip = null;
            clearItineraryLayer(TRIP_LAYER_OWNER);
        }
    }
});

registerMapFeature({
    id: 'railTrip',
    claimsItem: isRailTrip,
    keepsBuiltInActions: ['share'],
    leadingActions: (item) => (isRailTrip(item) ? ['rail_trip_back', ...(trainFollowSupported ? ['rail_trip_follow'] : [])] : []),
    itemActions: (item) =>
        isRailTrip(item)
            ? [
                  { id: 'rail_trip_back', text: 'mdi-train', tooltip: lc('railway_station'), order: 5, main: true, leavesSearch: false, onTap: backToStation },
                  ...(trainFollowSupported
                      ? [{ id: 'rail_trip_follow', text: 'mdi-bell-plus-outline', tooltip: lc('train_follow'), order: 10, leavesSearch: false, onTap: toggleFollowShownTrip }]
                      : [])
              ]
            : []
});
