import { describe, expect, it, vi } from 'vitest';

vi.mock('~/helpers/locale', () => ({ lc: (key: string) => key }));

const { builtInSheetActions, getMainActionId, itemSheetState } = await import('./itemSheetActionRules');

const place = (extra: Record<string, any> = {}) => ({ properties: { name: 'Col', ...extra } }) as any;
const route = (extra: Record<string, any> = {}) => ({ route: {}, properties: {}, ...extra }) as any;

describe('itemSheetState', () => {
    it('tells a saved route from a place', () => {
        expect(itemSheetState(route({ id: 4 }), undefined)).toMatchObject({ isRoute: true, isTileRoute: false, canQueryProfile: true, canQueryStats: true, canBeEdited: true, canBeAdded: false });
        expect(itemSheetState(place(), undefined)).toMatchObject({ isRoute: false, canQueryProfile: false, canBeEdited: false, canBeAdded: true });
    });
    it('knows a route of the routes tiles: nothing to plan until it is saved', () => {
        expect(itemSheetState(route({ route: { osmid: '12' } }), undefined)).toMatchObject({ isTileRoute: true, canBeAdded: false });
        expect(itemSheetState(route({ properties: { layer: 'routes' } }), undefined).isTileRoute).toBe(true);
        expect(itemSheetState(route({ id: 3, properties: { layer: 'routes' } }), undefined).isTileRoute).toBe(false);
    });
    it('is editing the item the editing id belongs to, which can then be saved and not edited', () => {
        expect(itemSheetState(route({ id: 4, properties: { editingId: 4 } }), 4)).toMatchObject({ isEditingItem: true, canBeAdded: true, canBeEdited: false });
        expect(itemSheetState(route({ id: 4, properties: { editingId: 4 } }), 9).isEditingItem).toBe(false);
    });
});

describe('builtInSheetActions', () => {
    const base = {
        canBeAdded: false,
        canBeEdited: false,
        canBeNavigated: false,
        canCheckWeather: true,
        canQueryProfile: false,
        canQueryStats: false,
        hasLocation: false,
        isEditingItem: false,
        isRoute: false,
        isTileRoute: false,
        needsInstructions: false
    };
    const shown = (state: Partial<typeof base>, item: any) =>
        builtInSheetActions({ ...base, ...state, item })
            .filter((action) => action.when)
            .map((action) => action.id);
    it('gives a place its information, web, weather, astronomy, compass and share', () => {
        expect(shown({}, place({ address: { city: 'x' } }))).toEqual(['information', 'web', 'wikipedia', 'weather', 'astronomy', 'compass', 'share']);
    });
    it('asks for the address of a place that has none', () => {
        expect(shown({}, place())).toContain('address');
        expect(shown({}, place({ address: {} }))).not.toContain('address');
    });
    it('has no weather where it cannot be checked', () => {
        expect(shown({ canCheckWeather: false }, place())).not.toContain('weather');
    });
    it('plans a route, unless it comes from the tiles', () => {
        const item = route({ id: 2 });
        expect(shown({ isRoute: true }, item)).toContain('plan');
        expect(shown({ isRoute: true, isTileRoute: true }, item)).not.toContain('plan');
    });
    it('hides only a saved route', () => {
        expect(shown({ isRoute: true }, route({ id: 2 }))).toContain('hide');
        expect(shown({ isRoute: true }, route())).not.toContain('hide');
    });
    it('shows the compass of a route that is saved only once there is a location', () => {
        expect(shown({ isRoute: true }, route({ id: 2 }))).not.toContain('compass');
        expect(shown({ isRoute: true, hasLocation: true }, route({ id: 2 }))).toContain('compass');
        expect(shown({ isRoute: true }, route())).toContain('compass');
    });
    it('searches the web for a route only when it has a name of its own', () => {
        expect(shown({ isRoute: true }, route({ properties: { name: 'GR5' } }))).toContain('web');
        expect(shown({ isRoute: true }, route({ properties: { name: 'GR5', hasRealName: false } }))).not.toContain('web');
    });
    it('saves instead of adding while an item is edited', () => {
        const action = builtInSheetActions({ ...base, canBeAdded: true, isEditingItem: true, item: place() }).find(({ id }) => id === 'save');
        expect(action).toMatchObject({ text: 'mdi-content-save-outline', label: 'save', tooltip: 'save' });
        expect(builtInSheetActions({ ...base, canBeAdded: true, item: place() }).find(({ id }) => id === 'save')).toMatchObject({ text: 'mdi-map-plus', label: 'add' });
    });
});

describe('getMainActionId', () => {
    it('saves while editing, whatever else is possible', () => {
        expect(getMainActionId(true, true, true, true, [{ id: 'remove_waypoint' }])).toBe('save');
    });
    it('puts the waypoint of a route being planned before the navigation', () => {
        expect(getMainActionId(false, true, false, false, [{ id: 'remove_waypoint' }])).toBe('remove_waypoint');
        expect(getMainActionId(false, true, false, false, [{ id: 'add_waypoint' }])).toBe('navigate');
        expect(getMainActionId(false, false, true, false, [{ id: 'add_waypoint' }])).toBe('add_waypoint');
    });
    it('goes from navigating, to adding, to editing', () => {
        expect(getMainActionId(false, true, true, true, [])).toBe('navigate');
        expect(getMainActionId(false, false, true, true, [])).toBe('save');
        expect(getMainActionId(false, false, false, true, [])).toBe('edit');
    });
    it('falls back on the feature action that says it is the main one, or none', () => {
        expect(getMainActionId(false, false, false, false, [{ id: 'a' }, { id: 'b', main: true }])).toBe('b');
        expect(getMainActionId(false, false, false, false, [])).toBeNull();
    });
});
