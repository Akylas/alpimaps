import { type SharedTripLeg, resolveSharedLeg } from '~/features/trains/sharedTrip';
import { type TicketLeg, legArrivalOf } from '~/features/trains/tickets/ticketLegs';
import type { TransitousItinerary, TransitousLeg } from '~/features/trains/TransitousService';
import { isTransitLeg } from '~/features/trains/trainFollow';

/** the leg of a ticket, as the resolver of a shared SNCF Connect trip asks for it */
export function sharedLegOf(leg: TicketLeg): SharedTripLeg {
    return {
        from: leg.from,
        to: leg.to,
        trainName: leg.product ?? '',
        trainNumber: leg.trainNumber ?? '',
        departure: new Date(leg.departureMillis),
        arrival: new Date(legArrivalOf(leg))
    };
}

/** the train of the ticket in what the timetable gave: the one with its number, else the last (a share can only name the last) */
export function legTransitLeg(itinerary: TransitousItinerary | undefined, leg: TicketLeg): TransitousLeg | undefined {
    const trains = itinerary?.legs.filter(isTransitLeg) ?? [];
    return trains.find((train) => !!leg.trainNumber && train.tripShortName === leg.trainNumber) ?? trains[trains.length - 1];
}

/** when the train reaches the end of the ticket, delay included; `undefined` for a train the live data does not know */
export function liveArrivalOf(trip: TransitousLeg | undefined): number | undefined {
    if (!trip) {
        return undefined;
    }
    const millis = Date.parse(trip.to.arrival ?? trip.to.scheduledArrival ?? trip.endTime);
    return isNaN(millis) ? undefined : millis;
}

/** the trains found, one after the other, as one journey to follow; `undefined` when none was found */
export function followableItinerary(found: (TransitousItinerary | undefined)[]): TransitousItinerary | undefined {
    const itineraries = found.filter((itinerary) => !!itinerary?.legs.length);
    if (!itineraries.length) {
        return undefined;
    }
    const legs = itineraries.flatMap((itinerary) => itinerary.legs);
    return {
        startTime: legs[0].startTime,
        endTime: legs[legs.length - 1].endTime,
        duration: legs.reduce((sum, leg) => sum + leg.duration, 0),
        transfers: legs.filter(isTransitLeg).length - 1,
        legs
    };
}

export interface ResolvedTicketLeg {
    leg: TicketLeg;
    itinerary?: TransitousItinerary;
    trip?: TransitousLeg;
}

/** Looks the train of a ticket up in the live data. Never throws: a train not found keeps its ticket and shows its status once it appears. */
export async function resolveTicketLeg(leg: TicketLeg): Promise<ResolvedTicketLeg> {
    try {
        const itinerary = await resolveSharedLeg(sharedLegOf(leg));
        return { leg, itinerary, trip: legTransitLeg(itinerary, leg) };
    } catch (error) {
        DEV_LOG && console.error('resolveTicketLeg', leg.key, error);
        return { leg };
    }
}
