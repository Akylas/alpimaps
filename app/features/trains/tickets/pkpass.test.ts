import { describe, expect, it } from 'vitest';
import { couponPass, eventTicketPass, flightPass, semanticTrainPass, sncfPass } from '~/features/trains/tickets/passFixtures';
import { parsePass } from '~/features/trains/tickets/pkpass';

function accepted(json: string) {
    const outcome = parsePass(json);
    if (outcome.kind !== 'accepted') {
        throw new Error(`ignored: ${outcome.reason}`);
    }
    return outcome.pass;
}

describe('parsePass, an SNCF Connect pass', () => {
    it('reads the stations, the times and the train', () => {
        const pass = accepted(sncfPass());
        expect(pass).toMatchObject({ from: 'Lyon Part Dieu', to: 'Grenoble', product: 'TER', trainNumber: '17633', mode: 'train' });
        expect(pass.departureMillis).toBe(Date.parse('2026-12-25T18:16:00+01:00'));
        expect(pass.arrivalMillis).toBe(Date.parse('2026-12-25T19:39:00+01:00'));
    });

    it('reads the traveller and the booking reference', () => {
        const pass = accepted(sncfPass({ passenger: 'ALICE MARTIN', reference: 'ZZ99XX' }));
        expect(pass.passenger).toBe('Alice Martin');
        expect(pass.reference).toBe('ZZ99XX');
    });

    it('has no seat on a train without reservation', () => {
        const pass = accepted(sncfPass());
        expect(pass.coach).toBeUndefined();
        expect(pass.seat).toBeUndefined();
    });

    it('reads the coach and the seat of a reserved train', () => {
        const pass = accepted(sncfPass({ product: 'TGV INOUI', number: 'n° 5306', coach: '8', seat: '892' }));
        expect(pass).toMatchObject({ coach: '8', seat: '892', product: 'TGV INOUI', trainNumber: '5306' });
    });

    it('keeps the code as a byte string with its format', () => {
        const pass = accepted(sncfPass({ code: '\u0001FAKE\u0000CODEé' }));
        expect(pass.code).toEqual({ format: 'aztec', message: '\u0001FAKE\u0000CODEé', encoding: 'iso-8859-1', altText: 'Dossier ABC123' });
    });

    it('takes the product from the label of the number field', () => {
        expect(accepted(sncfPass({ product: 'INTERCITES', number: 'n° 4504' }))).toMatchObject({ product: 'INTERCITES', trainNumber: '4504' });
    });

    it('detects the operator', () => {
        expect(accepted(sncfPass({ product: 'TER' })).operator.id).toBe('ter');
        expect(accepted(sncfPass({ product: 'TGV INOUI', number: 'n° 5306' })).operator.id).toBe('tgv-inoui');
    });

    it('refuses a voided pass', () => {
        expect(parsePass(sncfPass({ voided: true }))).toMatchObject({ kind: 'ignored', reason: 'voided' });
    });
});

describe('parsePass, other operators', () => {
    it('reads the semantics when the operator fills them', () => {
        const pass = accepted(semanticTrainPass());
        expect(pass).toMatchObject({ from: 'Berlin Hbf', to: 'Hamburg Hbf', trainNumber: '1601', reference: 'XYZ789', passenger: 'Bob Durand', coach: '12', seat: '34', travelClass: '2' });
        // the current date, not the original one: the train left late
        expect(pass.departureMillis).toBe(Date.parse('2026-12-25T08:05:00+01:00'));
        expect(pass.code.format).toBe('qr');
        expect(pass.operator.id).toBe('other');
        expect(pass.operator.realtime).toBe('transitous');
    });
});

describe('parsePass, what is not a train or bus ticket', () => {
    it('ignores a flight boarding pass', () => {
        expect(parsePass(flightPass())).toMatchObject({ kind: 'ignored', reason: 'not_ground_transit', label: 'Example Airways' });
    });

    it('ignores an event ticket', () => {
        expect(parsePass(eventTicketPass())).toMatchObject({ kind: 'ignored', reason: 'not_boarding_pass', label: 'Example Concerts' });
    });

    it('ignores a coupon', () => {
        expect(parsePass(couponPass())).toMatchObject({ kind: 'ignored', reason: 'not_boarding_pass' });
    });

    it('ignores what is not JSON', () => {
        expect(parsePass('not a pass')).toMatchObject({ kind: 'ignored', reason: 'invalid' });
    });

    it('ignores a train pass that tells no departure time', () => {
        const pass = JSON.parse(sncfPass());
        pass.boardingPass.auxiliaryFields = [];
        pass.boardingPass.headerFields = [];
        delete pass.relevantDate;
        delete pass.relevantDates;
        expect(parsePass(JSON.stringify(pass))).toMatchObject({ kind: 'ignored', reason: 'incomplete' });
    });

    it('takes a bus ticket as a ground ticket', () => {
        const pass = JSON.parse(sncfPass());
        pass.boardingPass.transitType = 'PKTransitTypeBus';
        expect(accepted(JSON.stringify(pass)).mode).toBe('bus');
    });

    it('ignores a boat ticket', () => {
        const pass = JSON.parse(sncfPass());
        pass.boardingPass.transitType = 'PKTransitTypeBoat';
        expect(parsePass(JSON.stringify(pass))).toMatchObject({ kind: 'ignored', reason: 'not_ground_transit' });
    });
});
