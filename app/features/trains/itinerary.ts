import { closeBottomSheet, showBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte';
import { ApplicationSettings, ObservableArray } from '@nativescript/core';
import dayjs from 'dayjs';
import { get, writable } from 'svelte/store';
import { showError } from '@shared/utils/showError';
import { lc } from '~/helpers/locale';
import { getMapContext } from '~/mapModules/MapModule';
import { photonSearch } from '~/helpers/photonSearch';
import { type DirectionsPlace, registerMapFeature } from '~/mapModules/mapFeatures';
import type { IItem } from '~/models/Item';
import { decompress, networkService } from '~/services/NetworkService';
import type { TransitousItinerary, TransitousLeg } from '~/features/trains/TransitousService';
import { type TransitHistoryEntry, transitHistory } from '~/features/trains/history';
import type { MapPos } from '~/utils/geo';
import { geoJSONBounds } from '~/utils/geo';
import { itineraryFollowId } from '~/features/trains/trainFollow';
import { createOverlayLayer } from '~/features/trains/overlayLayer';
import { showTransitSheetView } from '~/features/trains/showTransitSheet';
import { trainFollowSupported } from '~/features/trains/trainFollowSupported';
import { visibleMapScreen } from '~/features/trains/transitSheet';
import { showSnack } from '~/utils/ui/index.common';

const PHOTON_STATION_TAGS = ['railway:station', 'railway:halt'];
const WALK_COLOR = '#808080';
const DEFAULT_COLOR = '#3F51B5';
/**
 * The drawn legs have their own id and the selected item another: a leg whose id matches the selection is drawn in the
 * style's selection blue, and the legs keep the colour of their line.
 */
const ITINERARY_ID = 20260101;
const SELECTED_ITINERARY_ID = 20260102;
const ITINERARY_TITLE = 'itinerary';

const overlay = createOverlayLayer({
    id: 'itinerary',
    tileLayer: 'directions',
    slot: 'search',
    source: { minZoom: 0, maxZoom: 24 },
    layer: () => ({
        layerBlendingSpeed: 0,
        labelBlendingSpeed: 0,
        labelRenderOrder: 'VECTOR_TILE_RENDER_ORDER_LAST',
        clickRadius: ApplicationSettings.getNumber('route_click_radius', 16)
    }),
    onFeatureClick: (event) => {
        if (displayed) {
            event.consumed = true;
            focusItinerary(displayed.itinerary, displayed.title, displayed.subtitle);
        }
    }
});
let layerOwner: string;

/** What the itineraries sheet shows, kept so it can come back after being hidden to look at the map. */
export interface ItinerarySession {
    from: { name: string; position: MapPos };
    to: { name: string; position: MapPos };
    time: Date | null;
    arriveBy: boolean;
    itineraries: TransitousItinerary[];
    selected?: TransitousItinerary;
}
let session: ItinerarySession;

/** Nothing when the panel is hidden or already collapsed. */
export function collapseDirectionsPanel() {
    return getMapContext().mapModules.directionsPanel?.collapse();
}
/** what is drawn, so a tap on it can select it */
let displayed: { itinerary: TransitousItinerary; title: string; subtitle?: string };

export function rememberItinerarySession(value: ItinerarySession) {
    session = value;
}

function legColor(leg: TransitousLeg) {
    if (leg.mode === 'WALK' || leg.mode === 'BIKE' || leg.mode === 'CAR') {
        return WALK_COLOR;
    }
    return leg.routeColor ? `#${leg.routeColor}` : DEFAULT_COLOR;
}

function legCoordinates(leg: TransitousLeg) {
    return decompress(leg.legGeometry.points, leg.legGeometry.precision ?? 6).map(({ lat, lon }) => [lon, lat]);
}

/**
 * The `directions` layer of the map style, drawn like the routes the panel computes: same width, arrows, selection.
 * `owner`: another feature draws it (a train picked on a board): it clears it with `clearItineraryLayer(owner)` and a tap on it does not select a journey.
 * The directions panel collapses to leave the map to the result, unless `collapsePanel` is false (the journeys sheet coming back as it was).
 */
export function showItineraryOnMap(
    itinerary: TransitousItinerary,
    { fit = true, title = ITINERARY_TITLE, subtitle, owner, collapsePanel = true }: { fit?: boolean; title?: string; subtitle?: string; owner?: string; collapsePanel?: boolean } = {}
) {
    clearItineraryLayer();
    const features: GeoJSON.Feature[] = itinerary.legs
        .filter((leg) => leg.legGeometry)
        .map((leg) => ({
            type: 'Feature',
            geometry: { type: 'LineString', coordinates: legCoordinates(leg) },
            properties: {
                id: ITINERARY_ID,
                class: 'transit',
                style: { color: legColor(leg) }
            }
        }));
    if (!features.length) {
        return;
    }
    overlay.setFeatures(features);
    displayed = owner ? null : { itinerary, title, subtitle };
    layerOwner = owner;
    if (collapsePanel) {
        // before the fit: it reads the room the panel leaves
        collapseDirectionsPanel();
    }

    if (fit) {
        getMapContext().getMap().camera().fitBounds(geoJSONBounds({ type: 'FeatureCollection', features }), { screen: visibleMapScreen(), duration: 200 });
    }
}

/**
 * Hides the itineraries sheet to look at the journey, or one of its legs: it is drawn, zoomed to and selected like a
 * line, and the selected item has an action to bring the sheet back.
 */
export async function focusItinerary(itinerary: TransitousItinerary, title: string, subtitle?: string) {
    try {
        showItineraryOnMap(itinerary, { fit: false, title, subtitle });
        const coordinates = itinerary.legs.filter((leg) => leg.legGeometry).flatMap(legCoordinates);
        closeBottomSheet();
        const item: IItem = {
            geometry: { type: 'LineString', coordinates },
            properties: { id: SELECTED_ITINERARY_ID, name: title, subtitle, itinerary: true },
            route: { osmid: itinerary.legs.find((leg) => leg.tripId)?.tripId ?? title, type: 'transit' }
        };
        const mapContext = getMapContext();
        await mapContext.selectItem({ item, isFeatureInteresting: true, showButtons: true });
        // the sheet is not up yet: the fit follows it
        mapContext.zoomToItem({ item, followInsets: true });
    } catch (error) {
        showError(error);
    }
}

export async function reopenItineraries() {
    if (!session) {
        return;
    }
    try {
        getMapContext().unselectItem();
        const ItinerariesBottomSheet = (await import('~/features/trains/ItinerariesBottomSheet.svelte')).default;
        await showTransitSheetView(
            ItinerariesBottomSheet,
            {
                from: session.from,
                to: session.to,
                time: session.time,
                arriveBy: session.arriveBy,
                initialItineraries: session.itineraries,
                initialSelected: session.selected
            },
            getMapContext().getMainPage()
        );
    } catch (error) {
        showError(error);
    }
}

/** `owner`: only what that feature drew goes */
export function clearItineraryLayer(owner?: string) {
    if (owner !== undefined && owner !== layerOwner) {
        return;
    }
    displayed = null;
    layerOwner = undefined;
    overlay.clear();
}

/** the journey leaves the map for good: the sheet cannot come back either */
export function clearItineraryFromMap() {
    session = null;
    clearItineraryLayer();
}

/** The journey's time, `null` for now. The options pills edit them, the request reads them. */
export const journeyTime = writable<Date | null>(null);
export const journeyArriveBy = writable(false);

async function computeJourney({ from, to }: { from: DirectionsPlace; to: DirectionsPlace }) {
    clearItineraryFromMap();
    const ItinerariesBottomSheet = (await import('~/features/trains/ItinerariesBottomSheet.svelte')).default;
    showTransitSheetView(ItinerariesBottomSheet, { from, to, time: get(journeyTime), arriveBy: get(journeyArriveBy) }, getMapContext().getMainPage());
}

function historySubtitle({ arriveBy, time }: TransitHistoryEntry) {
    return time ? `${lc(arriveBy ? 'arrive_by' : 'depart_at')} ${dayjs(time).format('ddd D MMM HH:mm')}` : lc('now');
}

function restoreJourney({ arriveBy, from, time, to }: TransitHistoryEntry) {
    const departure = time ? new Date(time) : null;
    getMapContext().mapModules.directionsPanel.setPlaces([from, to], 'journey');
    journeyTime.set(departure);
    journeyArriveBy.set(arriveBy);
    // a trip in the past would only give back what has already left
    if (!departure || departure.getTime() > Date.now()) {
        getMapContext().mapModules.directionsPanel.computeMode();
    }
}

async function showJourneyHistory() {
    try {
        const OptionSelect = (await import('~/components/common/OptionSelect.svelte')).default;
        const options = new ObservableArray(
            get(transitHistory).map((entry) => ({
                title: `${entry.from.name} → ${entry.to.name}`,
                subtitle: historySubtitle(entry),
                rightIcon: 'mdi-close',
                data: entry
            }))
        );
        const results = await showBottomSheet({
            parent: null,
            view: OptionSelect,
            skipCollapsedState: true,
            props: {
                height: Math.min(460, 80 + 64 * options.length),
                title: lc('transit_history'),
                titleIcon: 'mdi-history',
                rowHeight: 64,
                options,
                onRightIconTap: (item) => {
                    transitHistory.remove(item.data);
                    options.splice(options.indexOf(item), 1);
                }
            }
        });
        const entry: TransitHistoryEntry = (Array.isArray(results) ? results[0] : results)?.data;
        if (entry) {
            restoreJourney(entry);
            // closing the sheet hands the focus back to the search field
            getMapContext().unFocusSearch();
        }
    } catch (error) {
        showError(error);
    }
}

/** Follows the trains of the itinerary, or stops following them. */
export async function toggleItineraryFollow(itinerary: TransitousItinerary, title: string) {
    try {
        const { trainFollowService } = await import('~/features/trains/TrainFollowService');
        const id = itineraryFollowId(itinerary);
        if (get(trainFollowService.followedIds).includes(id)) {
            trainFollowService.unfollow(id);
        } else if ((await trainFollowService.followItinerary(itinerary, title)) === 'full') {
            showSnack({ message: lc('train_follow_limit') });
        }
    } catch (error) {
        showError(error);
    }
}

const isItinerary = (item: IItem) => !!session && !!item?.properties?.itinerary;
const canFollowDisplayed = () => trainFollowSupported && !!displayed && !!itineraryFollowId(displayed.itinerary);

registerMapFeature({
    id: 'itinerary',
    claimsItem: (item) => !!item?.properties?.itinerary,
    keepsBuiltInActions: ['share'],
    leadingActions: (item) => (isItinerary(item) ? ['itineraries', ...(canFollowDisplayed() ? ['itinerary_follow'] : [])] : []),
    itemActions: (item) =>
        isItinerary(item)
            ? [
                  { id: 'itineraries', text: 'mdi-transit-connection-variant', tooltip: lc('itineraries'), order: 5, main: true, onTap: reopenItineraries },
                  ...(canFollowDisplayed()
                      ? [
                            {
                                id: 'itinerary_follow',
                                text: 'mdi-bell-plus-outline',
                                tooltip: lc('train_follow'),
                                order: 10,
                                leavesSearch: false,
                                onTap: () => toggleItineraryFollow(displayed.itinerary, displayed.title)
                            }
                        ]
                      : [])
              ]
            : [],
    searchSources: [
        {
            id: 'stations',
            mode: 'journey',
            // far stations are not in a general query's 40 results: ask for them alone
            search: async (options) => (networkService.connected && ApplicationSettings.getBoolean('searchUsingPhoton', true) ? photonSearch(options, PHOTON_STATION_TAGS) : [])
        }
    ],
    directionsModes: [
        {
            id: 'journey',
            icon: 'mdi-train',
            get title() {
                return lc('transit_mode');
            },
            options: () => import('~/features/trains/JourneyOptions.svelte'),
            history: { items: transitHistory, show: showJourneyHistory },
            compute: computeJourney,
            clear: clearItineraryFromMap
        }
    ]
});
