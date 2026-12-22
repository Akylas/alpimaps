import { describe, expect, it } from 'vitest';
import { accuracyText, pillMode } from './pillState';

describe('pillMode', () => {
    it('says locating while the fix is awaited', () => {
        expect(pillMode(true, true, false)).toBe('locating');
        expect(pillMode(true, false, false)).toBe('locating');
    });
    it('says following right after watching starts', () => {
        expect(pillMode(false, true, false)).toBe('following');
    });
    it('folds away once settled', () => {
        expect(pillMode(false, true, true)).toBeNull();
    });
    it('is gone when nothing happens', () => {
        expect(pillMode(false, false, false)).toBeNull();
    });
});

describe('accuracyText', () => {
    it('is empty without an accuracy', () => {
        expect(accuracyText(null)).toBe('');
        expect(accuracyText(undefined)).toBe('');
        expect(accuracyText(0)).toBe('');
    });
    it('rounds metres', () => {
        expect(accuracyText(34.6)).toBe('±35 m');
    });
});
