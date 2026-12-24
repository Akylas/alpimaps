import { type LegCode, type TicketLeg, type TicketTrip, legArrivalOf } from '~/features/trains/tickets/ticketLegs';
import type { ItineraryFollow, TrainFollow } from '~/features/trains/trainFollow';

/** a page of the tickets pager: one scannable code of one train */
export interface TicketPage {
    legIndex: number;
    codeIndex: number;
    leg: TicketLeg;
    entry: LegCode;
}

/** one page per code, the trains in order, a train's codes in the order of its tickets */
export function pagesOf(legs: TicketLeg[]): TicketPage[] {
    return legs.flatMap((leg, legIndex) => leg.codes.map((entry, codeIndex) => ({ legIndex, codeIndex, leg, entry })));
}

/** The page to open on: the code of the train you are on or about to take, the next one after it arrived. */
export function currentPageIndex(pages: TicketPage[], now: number) {
    if (!pages.length) {
        return 0;
    }
    const index = pages.findIndex((page) => legArrivalOf(page.leg) > now);
    return index === -1 ? pages.findIndex((page) => page.legIndex === pages[pages.length - 1].legIndex) : index;
}

/** the first page of a train, -1 when it has none */
export function pageOfLeg(pages: TicketPage[], legKey: string) {
    return pages.findIndex((page) => page.leg.key === legKey);
}

/** where the travellers of a train sit; no seat for a train that is not reserved */
export function seatSummary(leg: TicketLeg) {
    const travellers = leg.codes.flatMap((entry) => entry.travellers);
    const seated = travellers.filter((traveller) => traveller.seat);
    return {
        coaches: [...new Set(seated.map((traveller) => traveller.coach).filter(Boolean))],
        seats: seated.map((traveller) => traveller.seat),
        travellers: travellers.length
    };
}

/** the tickets of the trains of a followed trip, in the order of the trip */
export function legsForFollow(follow: ItineraryFollow, legs: TicketLeg[]) {
    return follow.legs.flatMap((followLeg) => legs.filter((leg) => leg.tripId && leg.tripId === followLeg.tripId));
}

/** each trip with the follow that holds one of its trains, if any */
export function tripsWithFollows(trips: TicketTrip[], follows: TrainFollow[]) {
    return trips.map((trip) => {
        const follow = follows.find((candidate) => candidate.kind === 'itinerary' && candidate.legs.some((followLeg) => trip.legs.some((leg) => leg.tripId && leg.tripId === followLeg.tripId)));
        return { trip, followId: follow?.id };
    });
}
