import { describe, expect, it } from 'vitest';
import { uniqueMapId } from './mapIds';

describe('uniqueMapId', () => {
    it('gives each instance of a map its own id', () => {
        const first = uniqueMapId('routeHero');
        const second = uniqueMapId('routeHero');
        expect(first).not.toBe(second);
        expect(first.startsWith('routeHero')).toBe(true);
    });

    it('does not reuse a number across kinds of map', () => {
        expect(uniqueMapId('train')).not.toBe(uniqueMapId('routeHero'));
    });
});
