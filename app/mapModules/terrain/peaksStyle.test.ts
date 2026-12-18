import { describe, expect, it, vi } from 'vitest';
import { summitRowHeight } from './peaksStyle';

vi.mock('~/helpers/theme', () => ({ isEInk: false }));

describe('summitRowHeight', () => {
    it('lowers the automatic row by the room the top controls take, so the names start under them', () => {
        expect(summitRowHeight({ manual: 0, nameHeight: 120, topClearance: 88 })).toBe(208);
    });

    it('keeps a row the user set as it is', () => {
        expect(summitRowHeight({ manual: 150, nameHeight: 120, topClearance: 88 })).toBe(150);
    });
});
