import { describe, expect, it, vi } from 'vitest';

vi.mock('~/helpers/locale', () => ({ lc: (key: string, ...args: unknown[]) => [key, ...args].join(':') }));

import type { LineDirection, StopLine } from '~/features/trains/lines';
import { boardGroups, delayText, departureCountdown, delayMinutes, stationStatus } from '~/features/trains/stopBoard';

const NOW = new Date(2026, 11, 18, 18, 24, 0).getTime();
const at = (minutes: number) => new Date(NOW + minutes * 60000);

describe('departureCountdown', () => {
    it('says now when the bus is leaving', () => {
        expect(departureCountdown(at(0), NOW)).toMatchObject({ text: 'transit_now', unit: '', clock: '18:24' });
        expect(departureCountdown(at(-1), NOW).text).toBe('transit_now');
    });

    it('counts the minutes under an hour, the clock under it', () => {
        expect(departureCountdown(at(4), NOW)).toEqual({ text: '4', unit: 'minutes_short', clock: '18:28', day: '' });
        expect(departureCountdown(at(59), NOW).text).toBe('59');
    });

    it('leads with the clock from an hour on, and says the day when it is not today', () => {
        expect(departureCountdown(at(60), NOW)).toEqual({ text: '19:24', unit: '', clock: '', day: '' });
        const tomorrow = new Date(2026, 11, 19, 5, 8).getTime() - NOW;
        expect(departureCountdown(at(tomorrow / 60000), NOW)).toEqual({ text: '05:08', unit: '', clock: '', day: 'tomorrow' });
    });
});

describe('delayMinutes and delayText', () => {
    it('is the minutes behind the schedule, written +n only when late', () => {
        expect(delayMinutes(at(5), at(2))).toBe(3);
        expect(delayText(3)).toBe('+3');
        expect(delayText(0)).toBe('');
        expect(delayText(-2)).toBe('');
    });
});

describe('stationStatus', () => {
    it('is cancelled first, then late, then soon', () => {
        expect(stationStatus({ time: at(7), scheduled: at(0), cancelled: true }, NOW)).toEqual({ kind: 'cancelled', minutes: 0 });
        expect(stationStatus({ time: at(7), scheduled: at(0) }, NOW)).toEqual({ kind: 'late', minutes: 7 });
        expect(stationStatus({ time: at(6), scheduled: at(6) }, NOW)).toEqual({ kind: 'soon', minutes: 6 });
    });

    it('says nothing for a train that is not soon', () => {
        expect(stationStatus({ time: at(30), scheduled: at(30) }, NOW)).toEqual({ kind: null, minutes: 0 });
    });
});

function line(id: string, directions: LineDirection[] = []): StopLine {
    return { id, shortName: id, mode: 'BUS', color: null, textColor: null, stopIds: [], position: { lat: 0, lon: 0 }, directions };
}
function direction(minutes: number, directionId = 0): LineDirection {
    return { directionId, headsign: 'h', tripId: `t${directionId}`, departures: [{ time: at(minutes), scheduled: at(minutes), realTime: false }] };
}
const rowsOf = (...lines: StopLine[]) => lines.flatMap((stopLine) => stopLine.directions.map((lineDirection, directionIndex) => ({ line: stopLine, direction: lineDirection, directionIndex })));

describe('boardGroups', () => {
    it('keeps the lines leaving today as they come, the ones of tomorrow after', () => {
        const today = line('A', [direction(1)]);
        const tomorrow = line('E', [direction(600)]);
        const groups = boardGroups({ rows: rowsOf(today, tomorrow), lines: [today, tomorrow], tomorrow: [], now: NOW });
        expect(groups.running.map((row) => row.line.id)).toEqual(['A']);
        expect(groups.later.map((row) => row.line.id)).toEqual(['E']);
        expect(groups.laterTitle).toBe('not_running_now');
    });

    it('puts a line with no departure left in the group with its first departure tomorrow', () => {
        const running = line('A', [direction(1)]);
        const idle = line('C5');
        const idleTomorrow = line('C5', [direction(12 * 60)]);
        const groups = boardGroups({ rows: rowsOf(running), lines: [running, idle], tomorrow: [idleTomorrow], now: NOW });
        expect(groups.later).toHaveLength(1);
        expect(groups.later[0].line.id).toBe('C5');
        expect(groups.later[0].direction).toBe(idleTomorrow.directions[0]);
    });

    it('keeps a line with nothing to say in the group, without a time', () => {
        const idle = line('C5');
        const groups = boardGroups({ rows: [], lines: [idle], tomorrow: [], now: NOW });
        expect(groups.later).toEqual([{ line: idle, direction: null, directionIndex: 0 }]);
    });

    it('titles the group nothing more tonight when no line is running, tomorrow first departure first', () => {
        const first = line('E', [direction(900)]);
        const second = line('A', [direction(700)]);
        const groups = boardGroups({ rows: rowsOf(first, second), lines: [first, second], tomorrow: [], now: NOW });
        expect(groups.running).toEqual([]);
        expect(groups.laterTitle).toBe('nothing_more_tonight');
        expect(groups.later.map((row) => row.line.id)).toEqual(['A', 'E']);
    });

    it('lists the lines leaving today soonest first', () => {
        const later = line('E', [direction(9)]);
        const sooner = line('A', [direction(2)]);
        const groups = boardGroups({ rows: rowsOf(later, sooner), lines: [later, sooner], tomorrow: [], now: NOW });
        expect(groups.running.map((row) => row.line.id)).toEqual(['A', 'E']);
    });

    it('filters on a line', () => {
        const first = line('A', [direction(1)]);
        const second = line('E', [direction(2)]);
        const groups = boardGroups({ rows: rowsOf(first, second), lines: [first, second], tomorrow: [], now: NOW, lineId: 'E' });
        expect(groups.running.map((row) => row.line.id)).toEqual(['E']);
        expect(groups.later).toEqual([]);
    });
});
