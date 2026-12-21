import { armedFollows } from '~/features/trains/tickets/importSelection';
import { followTicketTrip } from '~/features/trains/tickets/ticketImport';
import { ticketService } from '~/features/trains/tickets/ticketService';

/** when the next follow asked for far ahead is due, `undefined` when none waits */
export function nextArmAt() {
    return armedFollows(ticketService.trips(), Date.now()).nextAt;
}

/**
 * Starts the follows that were asked for when their trip was too far to follow and are due now (the day before its first train). The mark
 * goes first, so that a follow that fails (all the slots are taken) is not tried again and again: the tickets stay, the Follow button is there.
 */
export async function armDueFollows(now = Date.now()) {
    const { due } = armedFollows(ticketService.trips(), now);
    if (!due.length) {
        return;
    }
    const keys = new Set(due.flatMap((trip) => trip.legs.map((leg) => leg.key)));
    ticketService.save(ticketService.currentLegs().map((leg) => (keys.has(leg.key) ? { ...leg, followAtMillis: undefined } : leg)));
    for (const trip of due) {
        await followTicketTrip(trip);
    }
}
