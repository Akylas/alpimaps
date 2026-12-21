import { describe, expect, it } from 'vitest';
import { passedVerdict } from '~/features/trains/tickets/ticketLifecycle';

const HOUR = 60 * 60 * 1000;
const now = Date.parse('2026-12-25T20:00:00+01:00');
const ago = (hours: number) => now - hours * HOUR;

describe('passedVerdict', () => {
    it('keeps a trip that arrives later', () => {
        expect(passedVerdict({ scheduledArrivalMillis: now + HOUR, now })).toBe('keep');
    });

    it('drops a trip that arrived more than a day ago, whatever the live data says', () => {
        expect(passedVerdict({ scheduledArrivalMillis: ago(25), now })).toBe('drop');
        expect(passedVerdict({ scheduledArrivalMillis: ago(25), now, liveArrivalMillis: ago(24.5) })).toBe('drop');
    });

    it('asks the live data about a trip scheduled to have arrived within the day', () => {
        expect(passedVerdict({ scheduledArrivalMillis: ago(1), now })).toBe('check');
    });

    it('drops it when the live data says the train did arrive', () => {
        expect(passedVerdict({ scheduledArrivalMillis: ago(1), now, liveArrivalMillis: ago(0.5) })).toBe('drop');
    });

    it('keeps it while the live data says the train is late and not there yet', () => {
        expect(passedVerdict({ scheduledArrivalMillis: ago(0.5), now, liveArrivalMillis: now + HOUR / 2 })).toBe('keep');
    });

    it('keeps a recent trip the live data does not know, then drops it once a delay is no longer believable', () => {
        expect(passedVerdict({ scheduledArrivalMillis: ago(1), now, liveUnknown: true })).toBe('keep');
        expect(passedVerdict({ scheduledArrivalMillis: ago(4), now, liveUnknown: true })).toBe('drop');
    });

    it('keeps a trip that is just arriving', () => {
        expect(passedVerdict({ scheduledArrivalMillis: now, now: now - 1000 })).toBe('keep');
    });
});
