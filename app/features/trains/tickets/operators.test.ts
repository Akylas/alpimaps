import { describe, expect, it } from 'vitest';
import { detectOperator, realtimeSourceOf } from '~/features/trains/tickets/operators';

describe('detectOperator', () => {
    const sncf = { organizationName: 'SNCF Connect', passTypeIdentifier: 'pass.com.voyages-sncf.app' };

    it('names the SNCF products from the label of the train number', () => {
        expect(detectOperator({ ...sncf, product: 'TER', trainNumber: '17616' })).toEqual({ id: 'ter', family: 'sncf', realtime: 'sncf-gtfs-rt' });
        expect(detectOperator({ ...sncf, product: 'TGV INOUI', trainNumber: '5306' }).id).toBe('tgv-inoui');
        expect(detectOperator({ ...sncf, product: 'INOUI', trainNumber: '5306' }).id).toBe('tgv-inoui');
        expect(detectOperator({ ...sncf, product: 'INTERCITES', trainNumber: '4504' }).id).toBe('intercites');
        expect(detectOperator({ ...sncf, product: 'OUIGO', trainNumber: '7801' }).id).toBe('ouigo');
        expect(detectOperator({ ...sncf, product: 'TRANSILIEN', trainNumber: 'KARE12' }).id).toBe('transilien');
    });

    it('guesses a TER from a five digit number when the pass does not say', () => {
        expect(detectOperator({ ...sncf, trainNumber: '96712' }).id).toBe('ter');
    });

    it('stays at SNCF when the product is unknown and the number does not tell', () => {
        expect(detectOperator({ ...sncf, trainNumber: '5306' })).toEqual({ id: 'sncf', family: 'sncf', realtime: 'sncf-gtfs-rt' });
    });

    it('knows SNCF from the organisation when the pass type is another', () => {
        expect(detectOperator({ organizationName: 'SNCF Voyageurs', passTypeIdentifier: 'pass.fr.other', product: 'TER' }).family).toBe('sncf');
    });

    it('leaves the other operators to Transitous', () => {
        expect(detectOperator({ organizationName: 'Deutsche Bahn', passTypeIdentifier: 'pass.de.bahn', product: 'ICE', trainNumber: '1601' })).toEqual({
            id: 'other',
            family: 'other',
            realtime: 'transitous'
        });
    });
});

describe('realtimeSourceOf', () => {
    it('says where the delays of an operator come from', () => {
        expect(realtimeSourceOf('ter')).toBe('sncf-gtfs-rt');
        expect(realtimeSourceOf('tgv-inoui')).toBe('sncf-gtfs-rt');
        expect(realtimeSourceOf('other')).toBe('transitous');
    });
});
