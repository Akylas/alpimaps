import { describe, expect, it } from 'vitest';
import { autoRerouteSkipReason } from './autoReroute';

const METERS = 0.00001;
const at = (meters: number) => ({ lat: 45 + meters * METERS, lon: 5 });
const NOW = 1_000_000;

// off route for a while, on the way back to a point 200 m from where the user is
function situation(overrides: Record<string, unknown> = {}) {
    return {
        enabled: true,
        rerouting: false,
        onDetour: false,
        now: NOW,
        lastAttempt: 0,
        offRouteSince: NOW - 30_000,
        offRouteLocation: at(0),
        location: at(50),
        target: { position: at(250) },
        maxDistance: 1000,
        hasOfflineRouting: () => true,
        ...overrides
    } as Parameters<typeof autoRerouteSkipReason>[0];
}

describe('autoRerouteSkipReason', () => {
    it('lets a user who has been off route for a while go for the way back', () => {
        expect(autoRerouteSkipReason(situation())).toBeUndefined();
    });

    it('skips what is switched off, running, or already a detour', () => {
        expect(autoRerouteSkipReason(situation({ enabled: false }))).toBe('disabled');
        expect(autoRerouteSkipReason(situation({ rerouting: true }))).toBe('one is already running');
        expect(autoRerouteSkipReason(situation({ onDetour: true }))).toBe('already on a detour');
    });

    it('does not retry before 30 s', () => {
        expect(autoRerouteSkipReason(situation({ lastAttempt: NOW - 29_000 }))).toContain('last attempt');
        expect(autoRerouteSkipReason(situation({ lastAttempt: NOW - 31_000 }))).toBeUndefined();
    });

    it('lets a user who just stepped aside be, until 20 s or 100 m', () => {
        expect(autoRerouteSkipReason(situation({ offRouteSince: NOW - 5_000 }))).toContain('off route for only');
        expect(autoRerouteSkipReason(situation({ offRouteSince: NOW - 5_000, location: at(120) }))).toBeUndefined();
        expect(autoRerouteSkipReason(situation({ offRouteSince: NOW - 21_000, location: at(5) }))).toBeUndefined();
    });

    it('does not apply that patience to a second attempt', () => {
        expect(autoRerouteSkipReason(situation({ lastAttempt: NOW - 40_000, offRouteSince: NOW - 5_000 }))).toBeUndefined();
    });

    it('needs a rejoin point that is near enough, in a straight line', () => {
        expect(autoRerouteSkipReason(situation({ target: null }))).toBe('no rejoin target');
        expect(autoRerouteSkipReason(situation({ maxDistance: 100 }))).toContain('away');
    });

    it('needs offline routing, and only asks for it when everything else allows', () => {
        expect(autoRerouteSkipReason(situation({ hasOfflineRouting: () => false }))).toBe('no offline routing');
        const asked = [];
        autoRerouteSkipReason(situation({ enabled: false, hasOfflineRouting: () => asked.push(1) }));
        expect(asked).toEqual([]);
    });
});
