import { describe, expect, it } from 'vitest';
import { formatCoordinates } from './geo';

describe('formatCoordinates', () => {
    it('writes four decimals and the hemisphere', () => {
        expect(formatCoordinates({ lat: 45.92371, lon: 6.86944 })).toBe('45.9237° N, 6.8694° E');
    });

    it('uses S and W instead of a minus sign', () => {
        expect(formatCoordinates({ lat: -33.8688, lon: -151.2093 })).toBe('33.8688° S, 151.2093° W');
    });

    it('rounds, and keeps the trailing zeros', () => {
        expect(formatCoordinates({ lat: 0, lon: 10.5 })).toBe('0.0000° N, 10.5000° E');
    });
});
