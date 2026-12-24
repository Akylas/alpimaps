import { normalizeName, sameStation } from '~/features/trains/stationName';
import type { OperatorId } from '~/features/trains/tickets/operators';
import type { ParsedPass, TicketCode } from '~/features/trains/tickets/pkpass';

export interface TicketTraveller {
    name?: string;
    coach?: string;
    seat?: string;
    travelClass?: string;
}

/** one scannable code, and the travellers it covers: one each, or several sharing it */
export interface LegCode {
    code: TicketCode;
    travellers: TicketTraveller[];
}

/** one train of a ticket, whoever travels on it */
export interface TicketLeg {
    key: string;
    mode: 'train' | 'bus';
    operator: OperatorId;
    product?: string;
    trainNumber?: string;
    from: string;
    to: string;
    departureMillis: number;
    arrivalMillis?: number;
    reference?: string;
    codes: LegCode[];
    /** the follow of this trip is asked for and starts then: it was too far to follow when the passes came */
    followAtMillis?: number;
    /** the trip of the live data, once found */
    tripId?: string;
}

export interface TicketTrip {
    legs: TicketLeg[];
}

const HOUR = 60 * 60 * 1000;
// a wait longer than this is a stay: two trips
const MAX_CONNECTION = 6 * HOUR;
// leaving one station of a city for another takes a transfer: only one booking says they belong together
const MAX_CITY_TRANSFER = 3 * HOUR;
// a pass that does not tell when the train arrives
const DEFAULT_DURATION = 4 * HOUR;

export function legKeyOf(pass: Pick<ParsedPass, 'from' | 'to' | 'departureMillis' | 'trainNumber'>) {
    return `${normalizeName(pass.from)}>${normalizeName(pass.to)}@${pass.departureMillis}#${pass.trainNumber ?? ''}`;
}

const sameTraveller = (first: TicketTraveller, second: TicketTraveller) => first.name === second.name && first.coach === second.coach && first.seat === second.seat;

function addCode(codes: LegCode[], code: TicketCode, travellers: TicketTraveller[]) {
    const known = codes.find((entry) => entry.code.format === code.format && entry.code.message === code.message);
    if (!known) {
        codes.push({ code, travellers: [...travellers] });
        return;
    }
    for (const traveller of travellers) {
        if (!known.travellers.some((candidate) => sameTraveller(candidate, traveller))) {
            known.travellers.push(traveller);
        }
    }
}

/** the passes of one train (one per traveller, or one for all) become one leg with its codes */
export function groupPasses(passes: ParsedPass[]): TicketLeg[] {
    const legs = new Map<string, TicketLeg>();
    for (const pass of passes) {
        const key = legKeyOf(pass);
        let leg = legs.get(key);
        if (!leg) {
            leg = {
                key,
                mode: pass.mode,
                operator: pass.operator.id,
                ...(pass.product ? { product: pass.product } : {}),
                ...(pass.trainNumber ? { trainNumber: pass.trainNumber } : {}),
                from: pass.from,
                to: pass.to,
                departureMillis: pass.departureMillis,
                ...(pass.arrivalMillis !== undefined ? { arrivalMillis: pass.arrivalMillis } : {}),
                ...(pass.reference ? { reference: pass.reference } : {}),
                codes: []
            };
            legs.set(key, leg);
        }
        if (pass.code) {
            const { coach, passenger, seat, travelClass } = pass;
            addCode(leg.codes, pass.code, [{ ...(passenger ? { name: passenger } : {}), ...(coach ? { coach } : {}), ...(seat ? { seat } : {}), ...(travelClass ? { travelClass } : {}) }]);
        }
    }
    return [...legs.values()].sort((first, second) => first.departureMillis - second.departureMillis);
}

/** the legs of a new import joined to the ones stored: same train, same codes once, what was found about the train kept */
export function mergeLegs(stored: TicketLeg[], incoming: TicketLeg[]): TicketLeg[] {
    const legs = new Map(stored.map((leg) => [leg.key, { ...leg, codes: leg.codes.map((entry) => ({ ...entry, travellers: [...entry.travellers] })) }]));
    for (const leg of incoming) {
        const known = legs.get(leg.key);
        if (!known) {
            legs.set(leg.key, leg);
            continue;
        }
        for (const entry of leg.codes) {
            addCode(known.codes, entry.code, entry.travellers);
        }
        known.arrivalMillis ??= leg.arrivalMillis;
        known.reference ??= leg.reference;
    }
    return [...legs.values()].sort((first, second) => first.departureMillis - second.departureMillis);
}

export const legArrivalOf = (leg: TicketLeg) => leg.arrivalMillis ?? leg.departureMillis + DEFAULT_DURATION;

const firstWord = (name: string) => normalizeName(name).split(' ')[0];

function continues(previous: TicketLeg, leg: TicketLeg) {
    const wait = leg.departureMillis - legArrivalOf(previous);
    if (wait < 0 || wait > MAX_CONNECTION) {
        return false;
    }
    if (sameStation(previous.to, leg.from)) {
        return true;
    }
    return !!previous.reference && previous.reference === leg.reference && wait <= MAX_CITY_TRANSFER && firstWord(previous.to) === firstWord(leg.from);
}

/** A trip is a train, or trains taken one after the other: each leaves from where the one before arrived, soon enough to be a change. */
export function groupTrips(legs: TicketLeg[]): TicketTrip[] {
    const trips: TicketTrip[] = [];
    for (const leg of [...legs].sort((first, second) => first.departureMillis - second.departureMillis)) {
        const last = trips[trips.length - 1];
        if (last && continues(last.legs[last.legs.length - 1], leg)) {
            last.legs.push(leg);
        } else {
            trips.push({ legs: [leg] });
        }
    }
    return trips;
}

export function tripTitle(trip: TicketTrip) {
    return `${trip.legs[0].from} → ${trip.legs[trip.legs.length - 1].to}`;
}

/** the time between getting off train `index` of a trip and the next one leaving */
export function connectionMinutes(trip: TicketTrip, index: number) {
    return Math.round((trip.legs[index + 1].departureMillis - legArrivalOf(trip.legs[index])) / 60000);
}
