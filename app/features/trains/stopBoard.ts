import dayjs from 'dayjs';
import type { LineDirection, StopLine } from '~/features/trains/lines';
import { lc } from '~/helpers/locale';

/** Minutes: a departure leaving within it reads as a countdown, a later one as its clock. */
export const COUNTDOWN_LIMIT = 60;
/** Minutes: a train leaving within it says "in n min" under its clock. */
export const SOON_LIMIT = 30;

const MINUTE = 60000;

export interface Countdown {
    /** the big text: the minutes, "Now", or the clock */
    text: string;
    /** after the minutes */
    unit: string;
    /** under the big text, when it is minutes */
    clock: string;
    /** under the clock when the departure is not today */
    day: string;
}

/** What you wait for at a stop is minutes: the countdown is the big number, the clock under it. Past an hour the clock leads. */
export function departureCountdown(time: Date, now: number): Countdown {
    const minutes = Math.round((time.getTime() - now) / MINUTE);
    const clock = dayjs(time).format('HH:mm');
    if (minutes <= 0) {
        return { text: lc('transit_now'), unit: '', clock, day: '' };
    }
    if (minutes < COUNTDOWN_LIMIT) {
        return { text: `${minutes}`, unit: lc('minutes_short').toLowerCase(), clock, day: '' };
    }
    const today = dayjs(now);
    const day = dayjs(time).isSame(today, 'day') ? '' : dayjs(time).isSame(today.add(1, 'day'), 'day') ? lc('tomorrow') : dayjs(time).format('ddd D');
    return { text: clock, unit: '', clock: '', day };
}

/** Minutes behind the schedule. */
export function delayMinutes(time: Date, scheduled: Date) {
    return Math.round((time.getTime() - scheduled.getTime()) / MINUTE);
}

/** `+3` for a late one, nothing when on time or early. */
export function delayText(minutes: number) {
    return minutes > 0 ? `+${minutes}` : '';
}

export interface StationStatus {
    kind: 'cancelled' | 'late' | 'soon' | null;
    /** the delay of a late train, the wait of a soon one */
    minutes: number;
}

/** What a train says under its clock: cancelled, or `+n` when late, or "in n min" when soon (late wins: the clock is already moved). */
export function stationStatus({ cancelled, scheduled, time }: { time: Date; scheduled: Date; cancelled?: boolean }, now: number): StationStatus {
    if (cancelled) {
        return { kind: 'cancelled', minutes: 0 };
    }
    const delay = delayMinutes(time, scheduled);
    if (delay > 0) {
        return { kind: 'late', minutes: delay };
    }
    const wait = Math.round((time.getTime() - now) / MINUTE);
    return wait > 0 && wait < SOON_LIMIT ? { kind: 'soon', minutes: wait } : { kind: null, minutes: 0 };
}

/** A line going one way: the stop board has a row of each. `direction` is null for a line with nothing known to leave. */
export interface BoardRow {
    line: StopLine;
    direction: LineDirection | null;
    directionIndex: number;
}

export interface BoardGroups {
    /** leaving today, soonest first */
    running: BoardRow[];
    /** nothing more today: first departure tomorrow, soonest first, then the lines with no time */
    later: BoardRow[];
    laterTitle: string;
}

function firstTime(row: BoardRow) {
    return row.direction?.departures[0]?.time.getTime() ?? Infinity;
}

function leavesToday(row: BoardRow, now: number) {
    const time = firstTime(row);
    return dayjs(time).isSame(dayjs(now), 'day') || time - now < COUNTDOWN_LIMIT * MINUTE;
}

/**
 * The rows of a stop board in two groups. `rows` are the next departures; a line of `lines` with none is looked up in `tomorrow` (its first
 * departures the next morning) and kept, so a line that stopped for the night is still on the board. `lineId`: only that line.
 */
export function boardGroups({ lineId, lines, now, rows, tomorrow }: { rows: BoardRow[]; lines: StopLine[]; tomorrow: StopLine[]; now: number; lineId?: string }): BoardGroups {
    const idle = lines
        .filter((line) => !rows.some((row) => row.line.id === line.id))
        .flatMap<BoardRow>((line) => {
            const next = tomorrow.find((candidate) => candidate.id === line.id);
            return next?.directions.length ? next.directions.map((direction, directionIndex) => ({ line: next, direction, directionIndex })) : [{ line, direction: null, directionIndex: 0 }];
        });
    const shown = [...rows, ...idle].filter((row) => !lineId || row.line.id === lineId);
    const running = shown.filter((row) => row.direction && leavesToday(row, now)).sort((first, second) => firstTime(first) - firstTime(second));
    const later = shown.filter((row) => !running.includes(row)).sort((first, second) => firstTime(first) - firstTime(second));
    return { running, later, laterTitle: lc(running.length ? 'not_running_now' : 'nothing_more_tonight') };
}
