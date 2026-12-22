import { type FollowedCard, type StatusWord, statusWordOf } from '~/features/trains/followed';
import { lc } from '~/helpers/locale';

/** The word and the look (`late`, `risk`, `cancelled`, none for the calm ones) of the status pill of a card. */
export function statusPill(card: FollowedCard): { text: string; kind: string } {
    const word: StatusWord = statusWordOf(card);
    switch (word) {
        case 'cancelled':
            return { text: lc('cancelled'), kind: 'cancelled' };
        case 'lost':
            return { text: lc('no_trains_found'), kind: 'cancelled' };
        case 'changeMissed':
            return { text: lc('followed_change_missed'), kind: 'cancelled' };
        case 'changeRisk':
            return { text: lc('followed_change_risk'), kind: 'risk' };
        case 'arrived':
            return { text: lc('followed_arrived'), kind: '' };
        case 'delay':
            return { text: lc('followed_delay', card.delayMinutes), kind: 'late' };
        default:
            return { text: lc('followed_on_time'), kind: '' };
    }
}

/** `75` is `1 h 15`: the minutes left, as the big number of a card and its unit */
export function timeLeft(minutes: number): { value: string; unit: string } {
    if (minutes < 100) {
        return { value: `${minutes}`, unit: lc('followed_minutes_short').toLowerCase() };
    }
    const hours = Math.floor(minutes / 60);
    return { value: `${hours}:${String(minutes % 60).padStart(2, '0')}`, unit: 'h' };
}
