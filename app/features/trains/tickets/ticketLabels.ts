import type { TicketLeg } from '~/features/trains/tickets/ticketLegs';
import { seatSummary } from '~/features/trains/tickets/ticketPager';
import { lc } from '~/helpers/locale';

/** where the travellers of a train sit, in a line: `Coach 5 · seats 12, 13, 14`. Empty for a train without reservation. */
export function seatLineOf(leg: TicketLeg) {
    const { coaches, seats } = seatSummary(leg);
    if (!seats.length) {
        return '';
    }
    return [coaches.length ? lc('ticket_coach_n', coaches.join(', ')) : '', lc(seats.length === 1 ? 'ticket_seat_n' : 'ticket_seats_n', seats.join(', '))].filter(Boolean).join(' · ');
}
