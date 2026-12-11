import { RAIL_MODES, type TransitousItinerary, transitousService } from '~/features/trains/TransitousService';
import { isTransitLeg } from '~/features/trains/trainFollow';
import { lang } from '~/helpers/locale';

export interface SharedTripLeg {
    from: string;
    to: string;
    trainName: string;
    trainNumber: string;
    departure: Date;
    arrival: Date;
}

const DAY = 24 * 60 * 60 * 1000;
// the timetable has the train a few minutes off at most; this also absorbs a phone not set on the train's time zone
const DEPARTURE_TOLERANCE = 3 * 60 * 60 * 1000;
// the journey of the ticket is among the next ones leaving: a few before the time, in case of a walk to the station
const PLAN_LEAD = 10 * 60 * 1000;
const PLAN_COUNT = 8;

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
 * The journey the ticket is: the share names the train of each part of the trip, the last one when there are changes
 * (Paris → Grenoble is `12355` then `17596`, shared as `TER 17596`). The one leaving at the time of the ticket, not
 * the same number another day.
 */
export function pickItinerary(itineraries: TransitousItinerary[], leg: SharedTripLeg) {
    const departureOf = (itinerary: TransitousItinerary) => {
        const first = itinerary.legs.find(isTransitLeg);
        return Math.abs(Date.parse(first.from.scheduledDeparture ?? first.startTime) - leg.departure.getTime());
    };
    return itineraries
        .filter((itinerary) => itinerary.legs.some((transitLeg) => transitLeg.tripShortName === leg.trainNumber) && departureOf(itinerary) <= DEPARTURE_TOLERANCE)
        .sort((first, second) => departureOf(first) - departureOf(second))[0];
}

/** the rail station a ticket names, by its name */
async function stationOf(name: string) {
    const stops = await transitousService.geocode(name, lang);
    const station = stops.find((stop) => stop.modes?.some((mode) => RAIL_MODES.includes(mode)));
    return station && { lat: station.lat, lon: station.lon };
}

/** the journey of the ticket, `undefined` when the timetable does not have it */
export async function resolveSharedLeg(leg: SharedTripLeg): Promise<TransitousItinerary | undefined> {
    const [from, to] = await Promise.all([stationOf(leg.from), stationOf(leg.to)]);
    if (!from || !to) {
        return undefined;
    }
    const { itineraries } = await transitousService.plan({ from, to, time: new Date(leg.departure.getTime() - PLAN_LEAD), numItineraries: PLAN_COUNT });
    return pickItinerary(itineraries, leg);
}
