import { RAIL_MODES, type TransitousItinerary, type TransitousLeg, type TransitousStopTime, transitousService } from '~/features/trains/TransitousService';
import { lang } from '~/helpers/locale';

export interface SharedTripLeg {
    from: string;
    to: string;
    trainName: string;
    trainNumber: string;
    departure: Date;
    arrival: Date;
}

// the timetable has the train a few minutes off at most; this also absorbs a phone not set on the train's time zone
const TIME_TOLERANCE = 3 * 60 * 60 * 1000;
// the first train leaves at the time of the ticket
const DEPARTURE_TOLERANCE = 2 * 60 * 1000;
const DEPARTURES_LEAD = 10 * 60 * 1000;
// the arrivals asked for end an hour after the ticket's: the board goes back from there
const ARRIVALS_LEAD = 60 * 60 * 1000;
const STOP_TIMES_COUNT = 100;
const STATION_RADIUS = 300;

// "Departing on 10/12, from GRENOBLE at 05:46. Arriving at PARIS GARE DE LYON at 08:46 aboard TGV INOUI 6902."
const LEG_REGEXP = /(?:Departing|Returning) on (\d{1,2})\/(\d{1,2}), from (.+?) at (\d{1,2}):(\d{2})\. Arriving at (.+?) at (\d{1,2}):(\d{2}) aboard (.+?) (\d+)\./g;

/** a date without a year: the one of the years around now that is the nearest */
function dateOf(day: number, month: number, hours: number, minutes: number, now: Date) {
    const candidates = [-1, 0, 1].map((offset) => new Date(now.getFullYear() + offset, month - 1, day, hours, minutes));
    return candidates.sort((first, second) => Math.abs(first.getTime() - now.getTime()) - Math.abs(second.getTime() - now.getTime()))[0];
}

/** the text SNCF Connect shares for a booked trip, English only for now. `undefined` for any other text */
export function parseSncfTripShare(text: string, now = new Date()): SharedTripLeg[] | undefined {
    if (!text.includes('sncf-connect.com')) {
        return undefined;
    }
    const legs = [...text.matchAll(LEG_REGEXP)].map((match): SharedTripLeg => {
        const [, day, month, from, departureHours, departureMinutes, to, arrivalHours, arrivalMinutes, trainName, trainNumber] = match;
        const departure = dateOf(parseInt(day, 10), parseInt(month, 10), parseInt(departureHours, 10), parseInt(departureMinutes, 10), now);
        const arrival = new Date(departure.getFullYear(), departure.getMonth(), departure.getDate(), parseInt(arrivalHours, 10), parseInt(arrivalMinutes, 10));
        if (arrival < departure) {
            arrival.setDate(arrival.getDate() + 1);
        }
        return { from, to, trainName, trainNumber, departure, arrival };
    });
    return legs.length ? legs : undefined;
}

/**
 * The last train of the ticket, found by its arrival: the share names the last train of a journey with changes only
 * (Paris → Grenoble is `12355` then `17596`, shared as `TER 17596`). Not the same number another day.
 */
export function pickArrival(stopTimes: TransitousStopTime[], leg: SharedTripLeg) {
    const distance = (stopTime: TransitousStopTime) => Math.abs(Date.parse(stopTime.place.scheduledArrival ?? stopTime.place.arrival) - leg.arrival.getTime());
    return stopTimes.filter((stopTime) => stopTime.tripShortName === leg.trainNumber && distance(stopTime) <= TIME_TOLERANCE).sort((first, second) => distance(first) - distance(second))[0];
}

// the long distance trains first: a ticket with changes starts with one, and a station has many local trains at the same minute
const LONG_DISTANCE_MODES = ['HIGHSPEED_RAIL', 'LONG_DISTANCE', 'NIGHT_RAIL'];
const MAX_FIRST_TRAINS = 5;

/** the trains leaving at the time of the ticket: its first train is one of them */
export function pickDepartures(stopTimes: TransitousStopTime[], departureMillis: number) {
    const rank = (stopTime: TransitousStopTime) => (LONG_DISTANCE_MODES.includes(stopTime.mode) ? 0 : 1);
    return stopTimes
        .filter((stopTime) => Math.abs(Date.parse(stopTime.place.scheduledDeparture ?? stopTime.place.departure) - departureMillis) <= DEPARTURE_TOLERANCE)
        .sort((first, second) => rank(first) - rank(second))
        .slice(0, MAX_FIRST_TRAINS);
}

function normalizeName(name: string) {
    return name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

function sameStation(first: string, second: string) {
    const [firstName, secondName] = [normalizeName(first), normalizeName(second)];
    return !!firstName && !!secondName && (firstName === secondName || firstName.includes(secondName) || secondName.includes(firstName));
}

function placesOf(trip: TransitousLeg) {
    return [trip.from, ...(trip.intermediateStops ?? []), trip.to];
}

export function callsAt(trip: TransitousLeg, stationName: string) {
    return placesOf(trip).some((place) => sameStation(place.name, stationName));
}

/** a trip cut between two of its stops: it often runs further on both sides */
function cutTrip(trip: TransitousLeg, fromIndex: number, toIndex: number): TransitousLeg {
    const places = placesOf(trip);
    const from = places[fromIndex];
    const to = places[toIndex];
    return {
        ...trip,
        from,
        to,
        intermediateStops: places.slice(fromIndex + 1, toIndex),
        startTime: from.scheduledDeparture ?? from.departure ?? trip.startTime,
        endTime: to.scheduledArrival ?? to.arrival ?? trip.endTime
    };
}

/** a train's trip cut to the stops where the ticket gets on and off; the end of the trip for a stop it does not find */
export function sliceTrip(trip: TransitousLeg, fromName: string | undefined, toName: string): TransitousLeg {
    const places = placesOf(trip);
    const fromIndex = Math.max(0, fromName ? places.findIndex((place) => sameStation(place.name, fromName)) : 0);
    const toIndex = places.findIndex((place, index) => index > fromIndex && sameStation(place.name, toName));
    return cutTrip(trip, fromIndex, toIndex < 0 ? places.length - 1 : toIndex);
}

/**
 * Where the first train of a journey with changes reaches the last one: both trains cut there. With several stops in
 * common, the one with the shortest wait.
 */
export function connect(first: TransitousLeg, last: TransitousLeg) {
    const firstPlaces = placesOf(first);
    const lastPlaces = placesOf(last);
    let best: { firstIndex: number; lastIndex: number; wait: number };
    firstPlaces.forEach((arrival, firstIndex) => {
        lastPlaces.slice(0, -1).forEach((departure, lastIndex) => {
            const wait = Date.parse(departure.scheduledDeparture ?? departure.departure) - Date.parse(arrival.scheduledArrival ?? arrival.arrival);
            if (firstIndex > 0 && wait >= 0 && sameStation(arrival.name, departure.name) && (!best || wait < best.wait)) {
                best = { firstIndex, lastIndex, wait };
            }
        });
    });
    return best && { first: cutTrip(first, 0, best.firstIndex), last: cutTrip(last, best.lastIndex, lastPlaces.length - 1) };
}

/** a rail station a ticket names: a city has several stops, and the first is not always the one trains call at */
async function stationOf(name: string) {
    const stops = await transitousService.geocode(name, lang);
    const station = stops.find((stop) => stop.modes?.some((mode) => RAIL_MODES.includes(mode)));
    return station && { lat: station.lat, lon: station.lon };
}

function itineraryOf(...legs: TransitousLeg[]): TransitousItinerary {
    return { startTime: legs[0].startTime, endTime: legs[legs.length - 1].endTime, duration: legs.reduce((sum, leg) => sum + leg.duration, 0), transfers: legs.length - 1, legs };
}

/**
 * The journey of the ticket, `undefined` when the timetable does not have it. Works for a train already running.
 * The planner cannot be asked for it: it keeps only the best journeys, and the ticket may not be one of them.
 */
export async function resolveSharedLeg(leg: SharedTripLeg): Promise<TransitousItinerary | undefined> {
    const [origin, destination] = await Promise.all([stationOf(leg.from), stationOf(leg.to)]);
    if (!origin || !destination) {
        return undefined;
    }
    // every stop around, to catch the trains of the regional operators that call at their own stop of the station
    const arrivals = await transitousService.getStopTimesAround(destination, {
        arrivals: true,
        count: STOP_TIMES_COUNT,
        modes: RAIL_MODES,
        radius: STATION_RADIUS,
        time: new Date(leg.arrival.getTime() + ARRIVALS_LEAD)
    });
    const stopTime = pickArrival(arrivals, leg);
    const last = stopTime && (await transitousService.getTrip(stopTime.tripId));
    if (!last) {
        return undefined;
    }
    if (callsAt(last, leg.from)) {
        return itineraryOf(sliceTrip(last, leg.from, leg.to));
    }
    // the phone may not be on the train's time zone: the arrival tells how far off it is
    const skew = Date.parse(stopTime.place.scheduledArrival ?? stopTime.place.arrival) - leg.arrival.getTime();
    const departures = await transitousService.getStopTimesAround(origin, {
        count: STOP_TIMES_COUNT,
        modes: RAIL_MODES,
        radius: STATION_RADIUS,
        time: new Date(leg.departure.getTime() + skew - DEPARTURES_LEAD)
    });
    const lastPart = sliceTrip(last, undefined, leg.to);
    for (const departure of pickDepartures(departures, leg.departure.getTime() + skew)) {
        const first = await transitousService.getTrip(departure.tripId);
        const joined = first && connect(first, lastPart);
        if (joined) {
            return itineraryOf(joined.first, joined.last);
        }
    }
    // the first train is not found: what is left of the journey is the last train
    return itineraryOf(lastPart);
}
