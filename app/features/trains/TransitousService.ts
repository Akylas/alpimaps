import { knownFolders, path } from '@nativescript/core';
import { NoNetworkError, TimeoutError } from '@akylas/nativescript-app-utils/error';
import type { MapPos } from '~/utils/geo';
import { massifIcon, massifIconFontFamily } from '~/utils/massif';
import { type HttpRequestOptions, networkService } from '~/services/NetworkService';
import { getNetworkCacheMaxAge } from '~/services/networkCache';
import { addSncfRealtime } from '~/features/trains/SncfRealtimeService';

const STATION_RADIUS_DEGREES = 0.003;

// How long a response is served from the disk cache, in seconds. The stops, the lines of a stop and the paths of the
// lines of an area do not move: they last for the "network cache" setting (`getNetworkCacheMaxAge()`).
// The times do: a minute is short enough for a board and spares the service when sheets and pages are opened one after the other
const CACHE_GEOCODE = 24 * 60 * 60;
const CACHE_TRIP = 60;
const CACHE_PLAN = 60;
const CACHE_TIMES = 30;
// a timetable asked for a given time does not change while it is read
const CACHE_TIMES_AT = 120;

// Transitous answers fewer routes below this zoom
const ROUTE_SHAPES_ZOOM = 15;

// Transitous (MOTIS) is a volunteer-run, open-source-only service: identify the app and keep the attribution visible
export const TRANSITOUS_URL = 'https://api.transitous.org/api';
const HEADERS = { 'User-Agent': `${__APP_ID__}/${__APP_VERSION__} (https://github.com/Akylas/alpimaps)` };

const ARRIVALS_LOOKAHEAD = 90 * 60 * 1000;
const GONE_TOLERANCE = 2 * 60 * 1000;
export const RAIL_MODES = ['NIGHT_RAIL', 'HIGHSPEED_RAIL', 'LONG_DISTANCE', 'REGIONAL_RAIL', 'SUBURBAN'];
// what a station board lists: trains, long distance coaches (FlixBus...) and on-demand services (Flexibus...), not the local trams and buses
const STATION_MODES = [...RAIL_MODES, 'COACH', 'ODM'];

export interface TransitousPlace {
    name: string;
    stopId?: string;
    lat: number;
    lon: number;
    /** ISO, UTC. Already includes the real-time delay when there is one */
    arrival?: string;
    departure?: string;
    scheduledArrival?: string;
    scheduledDeparture?: string;
    track?: string;
    /** only when the feed gives it */
    scheduledTrack?: string;
    cancelled?: boolean;
    modes?: string[];
    /** `NOT_ALLOWED`: nobody gets on / off here */
    pickupType?: 'NORMAL' | 'NOT_ALLOWED';
    dropoffType?: 'NORMAL' | 'NOT_ALLOWED';
}

export interface TransitousStopTime {
    place: TransitousPlace;
    mode: string;
    realTime: boolean;
    headsign: string;
    displayName?: string;
    /** the commercial train number, as text */
    tripShortName?: string;
    routeId?: string;
    directionId?: number;
    routeShortName?: string;
    routeLongName?: string;
    routeColor?: string;
    routeTextColor?: string;
    agencyName?: string;
    tripId: string;
    tripFrom?: TransitousPlace;
    tripTo?: TransitousPlace;
    cancelled?: boolean;
}

export interface TransitousStop {
    id: string;
    name: string;
    lat: number;
    lon: number;
    modes?: string[];
}

/** a line serving a stop, as `v6/stop` lists it: no times, it runs or not */
export interface TransitousRoute {
    routeId: string;
    routeShortName: string;
    routeLongName: string;
    mode: string;
    routeColor?: string;
    routeTextColor?: string;
}

export interface TransitousLeg {
    mode: string;
    from: TransitousPlace;
    to: TransitousPlace;
    startTime: string;
    endTime: string;
    duration: number;
    realTime: boolean;
    headsign?: string;
    displayName?: string;
    routeId?: string;
    directionId?: number;
    routeShortName?: string;
    routeLongName?: string;
    routeColor?: string;
    routeTextColor?: string;
    agencyName?: string;
    agencyUrl?: string;
    /** where to buy tickets, when the operator publishes it */
    agencyFareUrl?: string;
    tripId?: string;
    tripFrom?: TransitousPlace;
    tripTo?: TransitousPlace;
    distance?: number;
    /** encoded polyline, precision in `legGeometry.precision` */
    legGeometry?: { points: string; length: number; precision?: number };
    intermediateStops?: TransitousPlace[];
    cancelled?: boolean;
    /** the commercial train number, as text */
    tripShortName?: string;
    wheelchairAccessible?: 'ACCESSIBLE' | 'NOT_ACCESSIBLE';
    bikesAllowed?: boolean;
    /** `COMPULSORY`: it must be booked */
    reservation?: 'NONE' | 'COMPULSORY';
}

export interface TransitousItinerary {
    startTime: string;
    endTime: string;
    duration: number;
    transfers: number;
    legs: TransitousLeg[];
}

export interface TransitousPlan {
    itineraries: TransitousItinerary[];
    nextPageCursor?: string;
    previousPageCursor?: string;
}

const SNCF_CONNECT_URL = 'https://www.sncf-connect.com/';

/** The operator's own ticket page when the feed has one, SNCF Connect for SNCF trains (their feeds carry no link). */
export function itineraryTicketUrl(itinerary: TransitousItinerary) {
    const transitLegs = itinerary.legs.filter((leg) => leg.mode !== 'WALK' && leg.mode !== 'BIKE' && leg.mode !== 'CAR');
    return (
        transitLegs.find((leg) => leg.agencyFareUrl)?.agencyFareUrl ||
        (transitLegs.some((leg) => /sncf/i.test(leg.agencyName ?? '')) ? SNCF_CONNECT_URL : undefined) ||
        transitLegs.find((leg) => leg.agencyUrl)?.agencyUrl
    );
}

/** "TER 96601" is the product "TER" and the train number "96601", "TGV INOUI 6902" "TGV INOUI" and "6902"; "K21" has no number */
export function splitTrainName(displayName?: string): { product?: string; number?: string } {
    const match = displayName?.match(/^(.*?)\s+([A-Za-z]{0,2}\d+)$/);
    return match ? { product: match[1], number: match[2] } : { product: displayName };
}
export function isRailMode(mode: string) {
    return RAIL_MODES.includes(mode);
}

const MODE_ICONS: Record<string, string> = {
    WALK: 'mdi-walk',
    BIKE: 'mdi-bike',
    CAR: 'mdi-car',
    BUS: 'mdi-bus',
    COACH: 'mdi-bus-side',
    TRAM: 'mdi-tram',
    SUBWAY: 'mdi-subway-variant',
    FERRY: 'mdi-ferry',
    AIRPLANE: 'mdi-airplane',
    FUNICULAR: 'mdi-gondola',
    AERIAL_LIFT: 'mdi-gondola'
};

export function modeIcon(mode: string) {
    return MODE_ICONS[mode] ?? (isRailMode(mode) ? 'mdi-train' : 'mdi-transit-connection-variant');
}

/** The icon of a mode: the metro is drawn with the map's own glyph, a train in a tunnel, the others with the mdi font (`fontFamily` null). */
export function modeGlyph(mode: string): { text: string; fontFamily: string | null } {
    return mode === 'SUBWAY' ? { text: massifIcon(['subway']), fontFamily: massifIconFontFamily() } : { text: modeIcon(mode), fontFamily: null };
}

function formatPosition(position: MapPos) {
    return `${position.lat},${position.lon}`;
}

let routeShapeFiles = 0;

class TransitousService {
    /**
     * `maxAge`: how long the cached answer to the same request is good for; `fresh`: ask again whatever is cached.
     * What was asked while online is in the disk cache, however old: it is all there is without a network, so it is the answer then.
     */
    private async get<T>(
        path: string,
        queryParams: Record<string, string | number | boolean>,
        { fresh = false, maxAge = 0, text = false, toFile }: { fresh?: boolean; maxAge?: number; text?: boolean; toFile?: string } = {}
    ) {
        // a request is rewritten as it is sent: each try has its own
        const send = (cachePolicy?: HttpRequestOptions['cachePolicy']) =>
            networkService.request<T>({
                url: `${TRANSITOUS_URL}/${path}`,
                method: 'GET',
                // `text`: the answer is left as it came, for a worker to read: it can be megabytes
                ...(text || toFile ? { toJSON: false } : {}),
                toFile,
                cachePolicy,
                // the server sets no cache time: the plugin replaces its cache headers with this one
                forceCacheMaxAge: maxAge || undefined,
                queryParams: { ...queryParams },
                headers: {
                    ...HEADERS,
                    // iOS picks the JSON parser from the request's content type, and then has no raw data left to save or hand over
                    ...(text || toFile ? { 'Content-Type': 'application/octet-stream' } : {})
                }
            });
        if (networkService.forcedOffline) {
            return send('offlineCache').catch(() => Promise.reject(new NoNetworkError({})));
        }
        // `connected` is the system's word and is wrong at times: the request tells
        try {
            return await send(fresh ? 'ignoreCache' : undefined);
        } catch (error) {
            try {
                return await send('offlineCache');
            } catch {
                // a native failure (-1) is the network gone on iOS, which the plugin does not tell from other failures
                throw !networkService.connected || error instanceof TimeoutError || error.statusCode === -1 ? new NoNetworkError({}) : error;
            }
        }
    }

    /** the stops around `position`, nearest first; `modes`: only those a vehicle of these modes serves */
    async findStops(position: MapPos, { maxStops = 3, modes, radius = STATION_RADIUS_DEGREES }: { maxStops?: number; modes?: string[]; radius?: number } = {}): Promise<TransitousStop[]> {
        const stops = await this.get<TransitousPlace[]>(
            'v6/map/stops',
            {
                min: formatPosition({ lat: position.lat - radius, lon: position.lon - radius }),
                max: formatPosition({ lat: position.lat + radius, lon: position.lon + radius }),
                grouped: false,
                ...(modes ? { modes: modes.join(',') } : {})
            },
            { maxAge: getNetworkCacheMaxAge() }
        );
        const squaredDistance = (stop: TransitousPlace) => (stop.lat - position.lat) ** 2 + (stop.lon - position.lon) ** 2;
        return stops
            .filter((stop) => stop.stopId && (!modes || stop.modes?.some((mode) => modes.includes(mode))))
            .sort((first, second) => squaredDistance(first) - squaredDistance(second))
            .slice(0, maxStops)
            .map((stop) => ({ id: stop.stopId, name: stop.name, lat: stop.lat, lon: stop.lon, modes: stop.modes }));
    }
    /** the stops a train can be taken from around `position`, nearest first */
    findRailStops(position: MapPos, maxStops = 3) {
        return this.findStops(position, { maxStops, modes: STATION_MODES });
    }
    async geocode(text: string, language: string): Promise<TransitousStop[]> {
        return this.get<TransitousStop[]>('v1/geocode', { text, type: 'STOP', language }, { maxAge: CACHE_GEOCODE });
    }

    /** `arrivals`: the trains reaching the stop instead of leaving it */
    async getStopTimes(stopId: string, { arrivals = false, count = 30, fresh, modes, time }: { arrivals?: boolean; count?: number; fresh?: boolean; modes?: string[]; time?: Date } = {}) {
        const { stopTimes } = await this.get<{ stopTimes: TransitousStopTime[] }>(
            'v6/stoptimes',
            {
                stopId,
                n: count,
                arriveBy: arrivals,
                ...(modes ? { mode: modes.join(',') } : {}),
                ...(time ? { time: time.toISOString() } : {})
            },
            { fresh, maxAge: time ? CACHE_TIMES_AT : CACHE_TIMES }
        );
        return stopTimes;
    }

    /** the next departures of the stops around `position`, in one request; `time`: those from then on, `arrivals`: the trains reaching them instead */
    async getStopTimesAround(
        position: MapPos,
        { arrivals = false, count = 30, fresh, modes, radius = 100, time }: { arrivals?: boolean; count?: number; fresh?: boolean; modes?: string[]; radius?: number; time?: Date } = {}
    ) {
        const { stopTimes } = await this.get<{ stopTimes: TransitousStopTime[] }>(
            'v6/stoptimes',
            {
                center: formatPosition(position),
                radius,
                n: count,
                ...(arrivals ? { arriveBy: true } : {}),
                ...(modes ? { mode: modes.join(',') } : {}),
                ...(time ? { time: time.toISOString() } : {})
            },
            { fresh, maxAge: time ? CACHE_TIMES_AT : CACHE_TIMES }
        );
        return stopTimes;
    }

    /**
     * The lines of a box with their paths, whatever the time. The answer is megabytes: it is written to a file, the
     * path of which is returned, for a worker to read and delete.
     */
    getRouteShapes({ max, min }: { max: MapPos; min: MapPos }) {
        return this.get<string>(
            'experimental/map/routes',
            { zoom: ROUTE_SHAPES_ZOOM, min: formatPosition(min), max: formatPosition(max) },
            { maxAge: getNetworkCacheMaxAge(), toFile: path.join(knownFolders.temp().path, `transit_lines_${Date.now()}_${++routeShapeFiles}.json`) }
        );
    }

    /** every line serving a stop and the ones of the same name around it, running soon or not */
    async getRoutesOfStop(stopId: string) {
        const { routes } = await this.get<{ routes: TransitousRoute[] }>('v6/stop', { stopId }, { maxAge: getNetworkCacheMaxAge() });
        return routes;
    }

    /** every line serving the stops around `position`, running soon or not */
    async getStopRoutes(position: MapPos, radius = 100) {
        const { routes } = await this.get<{ routes: TransitousRoute[] }>('v6/stop', { center: formatPosition(position), radius }, { maxAge: getNetworkCacheMaxAge() });
        return routes;
    }
    /** several stops of one station (SNCF and the regional operators) merged, next one first */
    async getStationTimes(stops: TransitousStop[], { arrivals = false, count = 30, fresh = false } = {}) {
        // arrivals can only be paged backwards: ask for the ones before a time in the future, then drop the gone ones
        const now = Date.now();
        const time = arrivals ? new Date(now + ARRIVALS_LOOKAHEAD) : undefined;
        const lists = await Promise.all(
            stops.map((stop) => this.getStopTimes(stop.id, { arrivals, count, fresh, modes: STATION_MODES, time }).then((stopTimes) => addSncfRealtime(stopTimes, arrivals)))
        );
        const timeOf = (stopTime: TransitousStopTime) => Date.parse((arrivals ? stopTime.place.arrival : stopTime.place.departure) ?? stopTime.place.arrival ?? stopTime.place.departure);
        // a station has a stop in each feed that serves it (the national one, the regional ones): the same train is in each
        const trains = new Map<string, TransitousStopTime>();
        for (const stopTime of lists.flat()) {
            if (timeOf(stopTime) < now - GONE_TOLERANCE) {
                continue;
            }
            const { number } = splitTrainName(stopTime.displayName || stopTime.routeShortName);
            const { scheduledArrival, scheduledDeparture } = stopTime.place;
            const scheduled = Date.parse(arrivals ? (scheduledArrival ?? scheduledDeparture) : (scheduledDeparture ?? scheduledArrival));
            const key = `${scheduled}|${stopTime.tripShortName || number || stopTime.displayName}|${stopTime.headsign ?? ''}`;
            const known = trains.get(key);
            if (!known || (stopTime.realTime && !known.realTime)) {
                trains.set(key, stopTime);
            }
        }
        return [...trains.values()].sort((first, second) => timeOf(first) - timeOf(second));
    }

    /** a running train with its whole path, one leg */
    async getTrip(tripId: string) {
        const { legs } = await this.get<TransitousItinerary>('v6/trip', { tripId }, { maxAge: CACHE_TRIP });
        return legs[0];
    }

    async plan({
        arriveBy = false,
        fresh,
        from,
        numItineraries = 5,
        pageCursor,
        time,
        to
    }: {
        arriveBy?: boolean;
        fresh?: boolean;
        from: MapPos;
        numItineraries?: number;
        pageCursor?: string;
        time?: Date;
        to: MapPos;
    }) {
        return this.get<TransitousPlan>(
            'v6/plan',
            {
                fromPlace: formatPosition(from),
                toPlace: formatPosition(to),
                arriveBy,
                numItineraries,
                ...(time ? { time: time.toISOString() } : {}),
                ...(pageCursor ? { pageCursor } : {})
            },
            { fresh, maxAge: CACHE_PLAN }
        );
    }
}

export const transitousService = new TransitousService();
