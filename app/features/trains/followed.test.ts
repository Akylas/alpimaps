import { describe, expect, it } from 'vitest';

import { type FollowedCard, type FollowedChange, buildFollowedCards, changeAfter, changeStateOf, legRowsOf, statusWordOf } from '~/features/trains/followed';
import type { ArrivalFollow, ArrivalModel, ItineraryFollow, ItineraryModel } from '~/features/trains/trainFollow';

const MINUTE = 60 * 1000;
const NOW = Date.UTC(2026, 11, 20, 12, 0);
const at = (minutes: number) => NOW + minutes * MINUTE;

const trip: ItineraryFollow = {
    id: 'a+b',
    kind: 'itinerary',
    title: 'Grenoble → Lyon',
    legs: [
        { trainName: 'TER', trainNumber: '96712', from: 'Grenoble', to: 'Bourgoin', tripId: 'a', fromStopId: '1', toStopId: '2', scheduledDepartureMillis: at(10), scheduledArrivalMillis: at(50) },
        { trainName: 'TER', trainNumber: '96888', from: 'Bourgoin', to: 'Lyon', tripId: 'b', fromStopId: '2', toStopId: '3', scheduledDepartureMillis: at(61), scheduledArrivalMillis: at(90) }
    ],
    scheduledArrivalMillis: at(90),
    createdAtMillis: 0
};

function model(overrides: Partial<ItineraryModel> = {}): ItineraryModel {
    return {
        id: 'a+b',
        legs: [
            { departureMillis: at(10), arrivalMillis: at(50), scheduledDepartureMillis: at(10), scheduledArrivalMillis: at(50), track: '1', arrivalTrack: '2' },
            { departureMillis: at(61), arrivalMillis: at(90), scheduledDepartureMillis: at(61), scheduledArrivalMillis: at(90), track: '4' }
        ],
        connections: [{ minutes: 11, scheduledMinutes: 11 }],
        fetchedAtMillis: NOW,
        expiresAtMillis: at(150),
        ...overrides
    };
}

describe('changeStateOf', () => {
    it('is at risk only when under the time it was meant to have, and under 10 minutes', () => {
        expect(changeStateOf(11, 11, false)).toBe('ok');
        expect(changeStateOf(6, 11, false)).toBe('risk');
        expect(changeStateOf(6, 6, false)).toBe('ok');
        expect(changeStateOf(0, 11, false)).toBe('missed');
        expect(changeStateOf(20, 20, true)).toBe('cancelled');
    });
});

describe('changeAfter', () => {
    it('joins the arrive track of a train and the leave track of the next one', () => {
        expect(changeAfter(trip, model(), 0)).toMatchObject({ station: 'Bourgoin', arriveTrack: '2', leaveTrack: '4', minutes: 11, state: 'ok', next: { number: '96888' } });
    });
    it('has no change after the last train', () => {
        expect(changeAfter(trip, model(), 1)).toBeUndefined();
    });
});

describe('buildFollowedCards', () => {
    it('shows a trip that has not left on its first train, with the leave track', () => {
        const [card] = buildFollowedCards([trip], { 'a+b': model() }, NOW);
        expect(card).toMatchObject({ phase: 'waiting', track: '1', trackIsArrival: false, timeMillis: at(10), status: 'ok', progress: null });
        expect(card.chips).toHaveLength(2);
    });

    it('turns to the arrive track once on board, with how far along the train is', () => {
        const [card] = buildFollowedCards([trip], { 'a+b': model() }, at(30));
        expect(card).toMatchObject({ phase: 'onBoard', track: '2', trackIsArrival: true, progress: 50, to: 'Bourgoin' });
        expect(card.change).toMatchObject({ state: 'ok' });
    });

    it('puts the trip at risk when the change is short because the train is late', () => {
        const late = model({
            legs: [
                { departureMillis: at(10), arrivalMillis: at(56), scheduledDepartureMillis: at(10), scheduledArrivalMillis: at(50), track: '1' },
                { departureMillis: at(61), arrivalMillis: at(90), scheduledDepartureMillis: at(61), scheduledArrivalMillis: at(90) }
            ],
            connections: [{ minutes: 5, scheduledMinutes: 11 }]
        });
        const [card] = buildFollowedCards([trip], { 'a+b': late }, at(30));
        expect(card.status).toBe('late');
        expect(card.change).toMatchObject({ state: 'risk', arrivalDelay: 6 });
    });

    it('goes on to the lost change when the change before the current train failed', () => {
        const missed = model({
            legs: [
                { departureMillis: at(10), arrivalMillis: at(62), scheduledDepartureMillis: at(10), scheduledArrivalMillis: at(50) },
                { departureMillis: at(61), arrivalMillis: at(90), scheduledDepartureMillis: at(61), scheduledArrivalMillis: at(90) }
            ],
            connections: [{ minutes: -1, scheduledMinutes: 11 }]
        });
        const [card] = buildFollowedCards([trip], { 'a+b': missed }, at(63));
        expect(card).toMatchObject({ phase: 'changeMissed', status: 'veryLate', to: 'Bourgoin' });
    });

    it('draws a trip nothing was fetched for yet from its schedule', () => {
        const [card] = buildFollowedCards([trip], {}, NOW);
        expect(card).toMatchObject({ id: 'a+b', phase: 'waiting', status: 'ok', timeMillis: at(10), delayMinutes: 0, fetchedAtMillis: 0 });
        expect(card.track).toBeUndefined();
        expect(card.change).toMatchObject({ station: 'Bourgoin', minutes: 11, state: 'ok' });
    });

    it('draws an arrival with its arrive track', () => {
        const arrival: ArrivalFollow = {
            id: 'x@y',
            kind: 'arrival',
            tripId: 'x',
            stopId: 'y',
            stopName: 'Lyon Part-Dieu',
            origin: 'Grenoble',
            trainName: 'TER',
            trainNumber: '96601',
            scheduledArrivalMillis: at(40),
            createdAtMillis: 0
        };
        const arrivalModel: ArrivalModel = {
            id: 'x@y',
            track: 'B',
            timeMillis: at(47),
            scheduledMillis: at(40),
            delayMinutes: 7,
            status: 'late',
            departureMillis: at(0),
            fetchedAtMillis: NOW,
            expiresAtMillis: at(100)
        };
        const [card] = buildFollowedCards([arrival], { 'x@y': arrivalModel }, NOW);
        expect(card).toMatchObject({ kind: 'arrival', track: 'B', trackIsArrival: true, status: 'late', delayMinutes: 7, phase: 'onBoard', title: 'Lyon Part-Dieu' });
    });
});

describe('statusWordOf', () => {
    const card = (overrides: Partial<FollowedCard>): FollowedCard => ({
        id: 'x',
        kind: 'arrival',
        chips: [],
        title: 'x',
        phase: 'waiting',
        status: 'ok',
        delayMinutes: 0,
        timeMillis: 0,
        scheduledMillis: 0,
        trackIsArrival: false,
        progress: null,
        ...overrides
    });

    it('says on time, or the minutes it is late from two', () => {
        expect(statusWordOf(card({}))).toBe('onTime');
        expect(statusWordOf(card({ delayMinutes: 1 }))).toBe('onTime');
        expect(statusWordOf(card({ delayMinutes: 7, status: 'late' }))).toBe('delay');
    });

    it('puts what is lost before the delay', () => {
        expect(statusWordOf(card({ status: 'cancelled', delayMinutes: 7 }))).toBe('cancelled');
        expect(statusWordOf(card({ phase: 'changeMissed', status: 'veryLate' }))).toBe('changeMissed');
        const change = { state: 'risk' } as FollowedChange;
        expect(statusWordOf(card({ change, delayMinutes: 7, status: 'late' }))).toBe('changeRisk');
        expect(statusWordOf(card({ change: { state: 'missed' } as FollowedChange }))).toBe('changeMissed');
    });

    it('says arrived once there, and train not found when the feed lost it', () => {
        expect(statusWordOf(card({ phase: 'arrived' }))).toBe('arrived');
        expect(statusWordOf(card({ status: 'lost' }))).toBe('lost');
    });
});

describe('legRowsOf', () => {
    it('lists the trains of a trip with their times and tracks, and the change after each', () => {
        const rows = legRowsOf(trip, model());
        expect(rows).toHaveLength(2);
        expect(rows[0]).toMatchObject({ tripId: 'a', from: 'Grenoble', to: 'Bourgoin', departureMillis: at(10), arrivalMillis: at(50), track: '1', arrivalTrack: '2', chip: { number: '96712' } });
        expect(rows[0].change).toMatchObject({ leaveTrack: '4' });
        expect(rows[1].change).toBeUndefined();
    });

    it('is one train for an arrival, which ends at the stop followed', () => {
        const arrival: ArrivalFollow = {
            id: 'x@y',
            kind: 'arrival',
            tripId: 'x',
            stopId: 'y',
            stopName: 'Lyon Part-Dieu',
            origin: 'Grenoble',
            trainName: 'TER',
            trainNumber: '96601',
            scheduledArrivalMillis: at(40),
            createdAtMillis: 0
        };
        const arrivalModel: ArrivalModel = {
            id: 'x@y',
            track: 'B',
            timeMillis: at(47),
            scheduledMillis: at(40),
            delayMinutes: 7,
            status: 'late',
            departureMillis: at(0),
            fetchedAtMillis: NOW,
            expiresAtMillis: at(100)
        };
        expect(legRowsOf(arrival, arrivalModel)).toEqual([
            expect.objectContaining({ tripId: 'x', from: 'Grenoble', to: 'Lyon Part-Dieu', departureMillis: at(0), arrivalMillis: at(47), arrivalTrack: 'B', scheduledArrivalMillis: at(40) })
        ]);
    });

    it('has no rows before a first fetch', () => {
        expect(legRowsOf(trip, undefined)).toEqual([]);
    });
});
