import { describe, expect, it } from 'vitest';
import { trackChange } from './editChanges';

describe('trackChange', () => {
    it('keeps the value of a field that is no longer what the item says', () => {
        expect(trackChange({}, 'name', 'Refuge', 'Refuge de Bellachat')).toEqual({ name: 'Refuge' });
    });

    it('forgets a field typed back to what the item says, so there is nothing left to save', () => {
        expect(trackChange({ name: 'Refuge' }, 'name', 'Refuge de Bellachat', 'Refuge de Bellachat')).toEqual({});
    });

    it('keeps the other fields and does not touch what it is given', () => {
        const changes = { phone: '1' };
        expect(trackChange(changes, 'name', 'A', 'B')).toEqual({ phone: '1', name: 'A' });
        expect(changes).toEqual({ phone: '1' });
    });

    it('keeps an emptied field: the property is cleared', () => {
        expect(trackChange({}, 'phone', '', '+33 4 50 53 00 00')).toEqual({ phone: '' });
    });
});
