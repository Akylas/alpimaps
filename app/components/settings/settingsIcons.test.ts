import { describe, expect, it, vi } from 'vitest';
import { withIcons } from './settingsIcons';

// the keys are not under test: any constant is its own name, the families are enum members
vi.mock('~/utils/constants', () => new Proxy({}, { get: (_target, name) => name, has: () => true }));
vi.mock('~/helpers/units', () => ({ UNIT_FAMILIES: { Distance: 'distance', Speed: 'speed' } }));

type Row = { type?: string; icon?: string; key?: string; id?: string };

describe('withIcons', () => {
    it('gives a row its icon by key, or by id when it has no key', () => {
        const [byKey, byId] = withIcons<Row>([{ key: 'clock_24' }, { id: 'export_settings' }]);
        expect(byKey.icon).toBe('ph-clock');
        expect(byId.icon).toBe('ph-export');
    });

    it('finds the icon of a setting declared by a constant', () => {
        expect(withIcons<Row>([{ key: 'SETTINGS_IMPERIAL' }])[0].icon).toBe('ph-ruler');
    });

    it('keeps the icon a row already has', () => {
        expect(withIcons<Row>([{ key: 'clock_24', icon: 'mine' }])[0].icon).toBe('mine');
    });

    it('leaves headers and unknown rows untouched', () => {
        const rows: Row[] = [{ type: 'header', key: 'clock_24' }, { type: 'sectionheader', id: 'feedback' }, { key: 'unknown' }];
        const result = withIcons(rows);
        result.forEach((row, index) => expect(row).toBe(rows[index]));
    });
});
