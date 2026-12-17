import { describe, expect, it } from 'vitest';
import { itemActionGroup, sortItemActions } from './itemActionOrder';

describe('itemActionGroup', () => {
    it('puts the route actions, the ones to learn and see, and the rest in three groups', () => {
        expect(itemActionGroup({ id: 'directions_from' })).toBe(0);
        expect(itemActionGroup({ id: 'stats' })).toBe(0);
        expect(itemActionGroup({ id: 'wikipedia' })).toBe(1);
        expect(itemActionGroup({ id: 'peaks' })).toBe(1);
        expect(itemActionGroup({ id: 'web' })).toBe(2);
        expect(itemActionGroup({ id: 'share' })).toBe(2);
    });

    it('places the action of a feature by its own order', () => {
        expect(itemActionGroup({ id: 'add_waypoint', order: 8 })).toBe(0);
        expect(itemActionGroup({ id: 'feature', order: 130 })).toBe(1);
        expect(itemActionGroup({ id: 'unknown' })).toBe(2);
    });
});

describe('sortItemActions', () => {
    it('keeps the leading actions first, then the table order', () => {
        const sorted = sortItemActions([{ id: 'share' }, { id: 'save' }, { id: 'information' }, { id: 'add_waypoint', order: 8 }], ['add_waypoint']);
        expect(sorted.map((action) => action.id)).toEqual(['add_waypoint', 'information', 'save', 'share']);
    });
});
