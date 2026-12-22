import { type TransitousPlace, type TransitousRoute, type TransitousStopTime, transitousService } from '~/features/trains/TransitousService';
import { delayMinutes } from '~/features/trains/stopBoard';
import type { MapPos } from '~/utils/geo';

/** Stops this close to the tapped one are its platforms and directions. */
const STOP_RADIUS = 100;
const STOP_TIMES_COUNT = 60;
const TIMESHEET_TIMES_COUNT = 40;
/** The departure lists of a stop looked at for the next trips of a line, which a busy stop fills with other lines. */
const TIMESHEET_WINDOWS = 5;
/** The departures a line shows per direction. */
const NEXT_DEPARTURES = 3;
/** The trips a timesheet page lists, one column each. */
export const TIMESHEET_TRIPS = 4;

export interface LineDeparture {
    /** with the real-time delay, when the feed has one */
    time: Date;
    scheduled: Date;
    realTime: boolean;
}

export interface LineDirection {
    directionId: number;
    headsign: string;
    /** where that trip ends: the branch of a line that forks, and unlike the headsign, a name */
    destination?: string;
    /** the next trip going this way: its path is the line's */
    tripId: string;
    departures: LineDeparture[];
}

/** A line serving a stop, as the stop's next departures tell it. */
export interface StopLine {
    id: string;
    shortName: string;
    longName?: string;
    mode: string;
    /** `#rrggbb`, null when the feed has none */
    color: string | null;
    textColor: string | null;
    /** the stops of the line around the one asked for, a line may leave from several */
    stopIds: string[];
    position: MapPos;
    directions: LineDirection[];
}

function feedColor(color?: string) {
    return color ? `#${color}` : null;
}

/** Shortest code first, then alphabetically: line numbers read as a list that way. */
export function compareLines(first: StopLine, second: StopLine) {
    const firstName = first.shortName || first.longName || '';
    const secondName = second.shortName || second.longName || '';
    return firstName.length === secondName.length ? firstName.localeCompare(secondName) : firstName.length - secondName.length;
}

function stopTimeDate(stopTime: TransitousStopTime, scheduled = false) {
    const { place } = stopTime;
    return new Date((scheduled ? (place.scheduledDeparture ?? place.scheduledArrival) : null) ?? place.departure ?? place.arrival);
}

/** The departures of one or several stops, one line per route. */
export function groupStopLines(stopTimes: TransitousStopTime[]): StopLine[] {
    const lines = new Map<string, StopLine>();
    for (const stopTime of stopTimes) {
        if (!stopTime.routeId || stopTime.cancelled) {
            continue;
        }
        let line = lines.get(stopTime.routeId);
        if (!line) {
            line = {
                id: stopTime.routeId,
                shortName: stopTime.routeShortName || stopTime.displayName,
                longName: stopTime.routeLongName,
                mode: stopTime.mode,
                color: feedColor(stopTime.routeColor),
                textColor: feedColor(stopTime.routeTextColor),
                stopIds: [],
                position: { lat: stopTime.place.lat, lon: stopTime.place.lon },
                directions: []
            };
            lines.set(stopTime.routeId, line);
        }
        if (stopTime.place.stopId && !line.stopIds.includes(stopTime.place.stopId)) {
            line.stopIds.push(stopTime.place.stopId);
        }
        const directionId = stopTime.directionId ?? 0;
        let direction = line.directions.find((candidate) => candidate.directionId === directionId);
        if (!direction) {
            direction = { directionId, headsign: stopTime.headsign, destination: stopTime.tripTo?.name, tripId: stopTime.tripId, departures: [] };
            line.directions.push(direction);
        }
        if (direction.departures.length < NEXT_DEPARTURES) {
            direction.departures.push({ time: stopTimeDate(stopTime), scheduled: stopTimeDate(stopTime, true), realTime: stopTime.realTime });
        }
    }
    const result = [...lines.values()].sort(compareLines);
    result.forEach((line) => line.directions.sort((first, second) => first.directionId - second.directionId));
    return result;
}

/** The lines leaving the stops around `position`, with their next departures: one request. */
export async function getStopLines(position: MapPos, { fresh = false } = {}) {
    return groupStopLines(await transitousService.getStopTimesAround(position, { fresh, radius: STOP_RADIUS, count: STOP_TIMES_COUNT }));
}

/** The first departures of tomorrow at the stops around `position`: what a line that stopped for the night leaves with. */
export async function getTomorrowStopLines(position: MapPos) {
    const time = new Date();
    time.setDate(time.getDate() + 1);
    time.setHours(EARLY_HOUR, 0, 0, 0);
    return groupStopLines(await transitousService.getStopTimesAround(position, { radius: STOP_RADIUS, count: MORNING_TIMES_COUNT, time }));
}

/** The kinds of line a stop list opens with. */
const MODE_ORDER = ['SUBWAY', 'TRAM', 'SUBURBAN', 'BUS'];
const MORNING_HOUR = 8;
/** Before the first service of most lines. */
const EARLY_HOUR = 4;
const MORNING_TIMES_COUNT = 200;

function modeRank(mode: string) {
    const index = MODE_ORDER.indexOf(mode);
    return index < 0 ? MODE_ORDER.length : index;
}

/** All the lines of a stop, metros first: the ones in `departureLines` keep their directions, the others have none yet. */
export function routesToLines(routes: TransitousRoute[], departureLines: StopLine[], position: MapPos): StopLine[] {
    return routes
        .map<StopLine>(
            (route) =>
                departureLines.find((line) => line.id === route.routeId) ?? {
                    id: route.routeId,
                    shortName: route.routeShortName,
                    longName: route.routeLongName || undefined,
                    mode: route.mode,
                    color: feedColor(route.routeColor),
                    textColor: feedColor(route.routeTextColor),
                    stopIds: [],
                    position,
                    directions: []
                }
        )
        .sort((first, second) => modeRank(first.mode) - modeRank(second.mode) || compareLines(first, second));
}

/** A line with no departure to come has no trip to draw yet: the stops' departures of tomorrow morning have one. */
/** `radius`: how far from `position` the stops are looked for, a tap on a line is not on a stop. */
export async function resolveLine(line: StopLine, position: MapPos, radius = STOP_RADIUS) {
    if (line.directions.length) {
        return line;
    }
    const time = new Date();
    time.setDate(time.getDate() + 1);
    time.setHours(MORNING_HOUR, 0, 0, 0);
    const stopTimes = await transitousService.getStopTimesAround(position, { radius, count: MORNING_TIMES_COUNT, time });
    // the map has the id of a route as the feed writes it, Transitous puts the name of the feed before: `feed_91`
    const lineStopTimes = stopTimes.filter((stopTime) => stopTime.routeId === line.id || stopTime.routeId?.endsWith(`_${line.id}`));
    const resolved = groupStopLines(lineStopTimes)[0] ?? null;
    if (resolved && resolved.stopIds.length > 1) {
        // the page marks the stops it was opened from: of those around, the one nearest to `position`
        const squaredDistance = ({ lat, lon }: TransitousPlace) => (lat - position.lat) ** 2 + (lon - position.lon) ** 2;
        const [nearest] = lineStopTimes.filter((stopTime) => stopTime.place.stopId).sort((first, second) => squaredDistance(first.place) - squaredDistance(second.place));
        resolved.stopIds = [nearest.place.stopId];
    }
    return resolved;
}

// a line page asks for one stop after the other as they are shown: not all at once
const MAX_STOP_REQUESTS = 3;
let runningStopRequests = 0;
const waitingStopRequests: (() => void)[] = [];

async function inStopRequestSlot<T>(request: () => Promise<T>) {
    if (runningStopRequests >= MAX_STOP_REQUESTS) {
        // the slot is handed over as it is freed: nobody can take it in between
        await new Promise<void>((resolve) => waitingStopRequests.push(resolve));
    } else {
        runningStopRequests++;
    }
    try {
        return await request();
    } finally {
        const next = waitingStopRequests.shift();
        if (next) {
            next();
        } else {
            runningStopRequests--;
        }
    }
}

/** The other lines of a stop, as chips: `excludedId` is the line the stop is read in. */
export async function getLinesAtStop(stopId: string, excludedId: string, position: MapPos) {
    const routes = await inStopRequestSlot(() => transitousService.getRoutesOfStop(stopId));
    return routesToLines(
        routes.filter((route) => route.routeId !== excludedId),
        [],
        position
    );
}

export async function getStopRoutes(position: MapPos) {
    return transitousService.getStopRoutes(position, STOP_RADIUS);
}

export interface TimesheetTrip {
    tripId: string;
    /** where it is headed */
    headsign: string;
}

export interface TimesheetCell {
    time: Date;
    /** minutes behind the schedule */
    delay: number;
}

export interface TimesheetStop {
    stopId: string;
    name: string;
    lat: number;
    lon: number;
    /** the other kinds of transport that serve the stop */
    modes: string[];
    /** one per trip, null where it does not stop */
    times: (TimesheetCell | null)[];
}

export interface TimesheetPage {
    trips: TimesheetTrip[];
    stops: TimesheetStop[];
    /** where the next page starts */
    nextTime?: Date;
}

/** The stops of several trips as one list: a stop a trip skips keeps its place, one only a trip serves goes after its previous stop. */
export function mergeStopSequences(sequences: TransitousPlace[][]): TransitousPlace[] {
    const merged: TransitousPlace[] = [];
    for (const sequence of sequences) {
        let insertAt = 0;
        for (const place of sequence) {
            const index = merged.findIndex((candidate) => candidate.stopId === place.stopId);
            if (index >= 0) {
                insertAt = index + 1;
            } else {
                merged.splice(insertAt, 0, place);
                insertAt += 1;
            }
        }
    }
    return merged;
}

function placeCell(place: TransitousPlace): TimesheetCell | null {
    const time = place.departure ?? place.arrival;
    if (!time) {
        return null;
    }
    const scheduled = place.scheduledDeparture ?? place.scheduledArrival ?? time;
    const actual = new Date(time);
    return { time: actual, delay: delayMinutes(actual, new Date(scheduled)) };
}

const stopTimeTime = (stopTime: TransitousStopTime) => Date.parse(stopTime.place.departure ?? stopTime.place.arrival);

/**
 * The trips of `line` found at the stop `stopId`, once each: its departures are asked window after window, each from a
 * second after the last time of the one before, as a busy stop fills a window with other lines. It stops when `enough`
 * says so (told the trips found and the last time of the window), when the stop has no more, or after `windows`.
 */
export async function collectStopTimes(
    line: StopLine,
    stopId: string,
    {
        count,
        enough,
        keep = () => true,
        time,
        windows
    }: { count: number; enough: (trips: TransitousStopTime[], lastTime: number) => boolean; keep?: (stopTime: TransitousStopTime) => boolean; time: Date; windows: number }
) {
    const trips = new Map<string, TransitousStopTime>();
    let from = time;
    for (let attempt = 0; attempt < windows; attempt++) {
        const stopTimes = await transitousService.getStopTimes(stopId, { count, time: from, modes: line.mode ? [line.mode] : undefined });
        if (!stopTimes.length) {
            break;
        }
        stopTimes.filter((stopTime) => stopTime.routeId === line.id && keep(stopTime)).forEach((stopTime) => trips.set(stopTime.tripId, stopTime));
        const lastTime = Math.max(...stopTimes.map(stopTimeTime));
        if (enough([...trips.values()], lastTime) || lastTime <= from.getTime()) {
            break;
        }
        from = new Date(lastTime + 1000);
    }
    return [...trips.values()];
}

/**
 * The next departures of `line`: the trips that end where `destination` is, or those going `directionId` when it is not
 * asked. A line that forks has trips to many ends, which share a few stops only; the direction id of a feed can give two
 * opposite ways the same number.
 */
async function nextLineDepartures(line: StopLine, directionId: number, time: Date, destination?: string) {
    const stopTimes = await collectStopTimes(line, line.stopIds[0], {
        count: TIMESHEET_TIMES_COUNT,
        enough: (trips) => trips.length >= TIMESHEET_TRIPS,
        keep: (stopTime) => !stopTime.cancelled && (destination ? stopTime.tripTo?.name === destination : (stopTime.directionId ?? 0) === directionId),
        time,
        windows: TIMESHEET_WINDOWS
    });
    return stopTimes.sort((first, second) => stopTimeTime(first) - stopTimeTime(second)).slice(0, TIMESHEET_TRIPS);
}

/** The next trips of `line` going `directionId` from `time` on, with the time they reach each of their stops. */
export async function getLineTimesheet(line: StopLine, directionId: number, time: Date): Promise<TimesheetPage> {
    const destination = line.directions.find((direction) => direction.directionId === directionId)?.destination;
    // no trip to that end: the page is of the direction
    const ofBranch = destination ? await nextLineDepartures(line, directionId, time, destination) : [];
    const departures = ofBranch.length ? ofBranch : await nextLineDepartures(line, directionId, time);
    if (!departures.length) {
        return { trips: [], stops: [] };
    }
    const answered = await Promise.all(departures.map(async (departure) => ({ departure, leg: await transitousService.getTrip(departure.tripId) })));
    const found = answered.filter(({ leg }) => !!leg);
    const legs = found.map(({ leg }) => leg);
    const tripPlaces = legs.map((leg) => [leg.from, ...(leg.intermediateStops ?? []), leg.to]);
    const stops = mergeStopSequences(tripPlaces).map<TimesheetStop>((place) => ({
        stopId: place.stopId,
        name: place.name,
        lat: place.lat,
        lon: place.lon,
        modes: place.modes ?? [],
        times: tripPlaces.map((places) => {
            const found = places.find((candidate) => candidate.stopId === place.stopId);
            return found ? placeCell(found) : null;
        })
    }));
    const last = departures[departures.length - 1];
    const lastTime = Date.parse(last.place.departure ?? last.place.arrival);
    return {
        trips: found.map(({ departure }) => ({ tripId: departure.tripId, headsign: departure.headsign })),
        stops,
        nextTime: new Date(lastTime + 60 * 1000)
    };
}

/** Windows asked to cover a day at one stop: a busy one fills each with other lines. */
const DAY_WINDOWS = 12;
const DAY_TIMES_COUNT = 60;

/** A trip of a line leaving one stop. */
export interface StopDeparture {
    tripId: string;
    time: Date;
    scheduled: Date;
    /** minutes behind the schedule */
    delay: number;
    realTime: boolean;
    cancelled: boolean;
}

function toStopDeparture(stopTime: TransitousStopTime): StopDeparture {
    const time = stopTimeDate(stopTime);
    const scheduled = stopTimeDate(stopTime, true);
    return { tripId: stopTime.tripId, time, scheduled, delay: delayMinutes(time, scheduled), realTime: stopTime.realTime, cancelled: !!stopTime.cancelled };
}

/** The trips to the end `destination`, else those going `directionId`: a line that forks has many ends, and the id of a feed is not to be trusted. */
function tripsOfDirection(stopTimes: TransitousStopTime[], directionId: number, destination?: string) {
    const ofBranch = destination ? stopTimes.filter((stopTime) => stopTime.tripTo?.name === destination) : [];
    return ofBranch.length ? ofBranch : stopTimes.filter((stopTime) => (stopTime.directionId ?? 0) === directionId);
}

/** The next `count` trips of `line` at the stop `stopId` from `time` on, those that run. */
export async function getNextAtStop(line: StopLine, directionId: number, stopId: string, time: Date, count: number): Promise<StopDeparture[]> {
    const destination = line.directions.find((direction) => direction.directionId === directionId)?.destination;
    const stopTimes = await collectStopTimes(line, stopId, {
        count: TIMESHEET_TIMES_COUNT,
        enough: (trips) => tripsOfDirection(trips, directionId, destination).length >= count,
        keep: (stopTime) => !stopTime.cancelled,
        time,
        windows: TIMESHEET_WINDOWS
    });
    return tripsOfDirection(stopTimes, directionId, destination)
        .map(toStopDeparture)
        .sort((first, second) => first.time.getTime() - second.time.getTime())
        .slice(0, count);
}

/**
 * The trips of `line` at the stop `stopId` over the day of `day`, cancelled ones too: the stop is asked from the start of the
 * day, then from where each window ended. The trips to the end of the line's direction are listed, those of the direction
 * when none goes there (the same choice as the timetable).
 */
export async function getLineDayAtStop(line: StopLine, directionId: number, stopId: string, day: Date): Promise<StopDeparture[]> {
    const start = new Date(day);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    const destination = line.directions.find((direction) => direction.directionId === directionId)?.destination;
    const stopTimes = await collectStopTimes(line, stopId, { count: DAY_TIMES_COUNT, enough: (_trips, lastTime) => lastTime >= end.getTime(), time: start, windows: DAY_WINDOWS });
    return tripsOfDirection(stopTimes, directionId, destination)
        .map(toStopDeparture)
        .filter((departure) => departure.time >= start && departure.time < end)
        .sort((first, second) => first.time.getTime() - second.time.getTime());
}

export interface HourCell {
    time: Date;
    minute: number;
    /** `next`: the first one still to come that runs */
    state: 'past' | 'next' | 'later';
    cancelled: boolean;
    delay: number;
}

export interface HourRow {
    hour: number;
    times: HourCell[];
}

/** The day of a stop as a printed timetable: the hours down, the minutes across. `markNext`: off for a day that is not today. */
export function hourRows(departures: StopDeparture[], now: number, markNext = true): HourRow[] {
    const rows: HourRow[] = [];
    let nextFound = !markNext;
    for (const departure of [...departures].sort((first, second) => first.time.getTime() - second.time.getTime())) {
        const hour = departure.time.getHours();
        let row = rows.find((candidate) => candidate.hour === hour);
        if (!row) {
            row = { hour, times: [] };
            rows.push(row);
        }
        let state: HourCell['state'] = 'later';
        if (departure.time.getTime() < now) {
            state = 'past';
        } else if (!nextFound && !departure.cancelled) {
            state = 'next';
            nextFound = true;
        }
        row.times.push({ time: departure.time, minute: departure.time.getMinutes(), state, cancelled: departure.cancelled, delay: departure.delay });
    }
    return rows;
}

/** The first trip not gone yet, among the times each has at the stop the timetable is read at: -1 when all are gone. */
export function nextTripIndex(times: (Date | null)[], now: number) {
    return times.findIndex((time) => time && time.getTime() >= now);
}
