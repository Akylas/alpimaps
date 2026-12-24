import { describe, expect, it } from 'vitest';
import { MAP_OPTION_PLACEMENT, type MapOptionBase, type MapOptionItem, ZOOM_GROUP, isTile, itemsChange, tabItems, visibleTabs } from './mapOptionRows';

type Option = MapOptionBase & { key: string };

const switchOption = (key: string, extra: Partial<Option> = {}): Option => ({ key, kind: 'switch', ...extra });
const available = (...options: Option[]) => {
    const byKey = new Map(options.map((option) => [option.key, option]));
    return (key: string) => byKey.get(key) ?? null;
};
const nobodyOn = () => false;

describe('isTile', () => {
    it('is a plain switch', () => {
        expect(isTile(switchOption('a'))).toBe(true);
    });
    it('is not a switch with a description, nor one left to the style, nor a slider', () => {
        expect(isTile(switchOption('a', { description: 'long text' }))).toBe(false);
        expect(isTile(switchOption('a', { styleOwned: true }))).toBe(false);
        expect(isTile({ kind: 'slider' })).toBe(false);
    });
});

describe('placement', () => {
    it('places every option once', () => {
        const keys = MAP_OPTION_PLACEMENT.map((placement) => placement.key);
        expect(new Set(keys).size).toBe(keys.length);
    });
});

describe('the ski pistes option', () => {
    it('is placed with the outdoor options of the features tab', () => {
        expect(MAP_OPTION_PLACEMENT).toContainEqual({ key: 'show_pistes', tab: 'features', group: 'map_options_outdoor' });
    });
    it('is a row of its own: its description says only some tiles have pistes', () => {
        const items = tabItems('features', available(switchOption('show_caravan_site'), switchOption('show_pistes', { description: 'only the Alpimaps tiles' })), nobodyOn, false);
        expect(items.map((item) => item.type)).toEqual(['sectionheader', 'tiles', 'row']);
        expect(items[2]).toMatchObject({ option: { key: 'show_pistes' } });
    });
});

describe('the mtb markings option', () => {
    it('is placed with the outdoor options of the features tab, next to the ski pistes', () => {
        expect(MAP_OPTION_PLACEMENT).toContainEqual({ key: 'mtb_markings', tab: 'features', group: 'map_options_outdoor' });
        expect(MAP_OPTION_PLACEMENT.some((placement) => placement.key === 'mtb_markings' && placement.tab === 'layers')).toBe(false);
    });
});

describe('visibleTabs', () => {
    it('drops a tab with no available option', () => {
        const tabs = visibleTabs(available(switchOption('contours'), switchOption('road_shields')));
        expect(tabs.map((tab) => tab.id)).toEqual(['layers', 'labels']);
    });
    it('does not keep a tab for a child option alone', () => {
        expect(visibleTabs(available({ key: 'contoursOpacity', kind: 'slider' }))).toEqual([]);
    });
});

describe('tabItems', () => {
    const overlays = ['contours', 'slopes', 'show_routes', 'items', 'buildings'].map((key) => switchOption(key));

    it('puts all the tiles of a group in one item under its header: the quick switches lay them out', () => {
        const items = tabItems('layers', available(...overlays), nobodyOn, false);
        expect(items.map((item) => item.type)).toEqual(['sectionheader', 'tiles']);
        expect(items[1]).toMatchObject({ options: [{ key: 'contours' }, { key: 'slopes' }, { key: 'show_routes' }, { key: 'items' }, { key: 'buildings' }] });
    });
    it('lists a described option as a row after the tiles', () => {
        const items = tabItems('3d', available(switchOption('lighting'), switchOption('models_3d', { description: 'trees' }), switchOption('building_ao')), nobodyOn, false);
        expect(items.map((item) => item.type)).toEqual(['sectionheader', 'tiles', 'row']);
        expect(items[1]).toMatchObject({ options: [{ key: 'lighting' }, { key: 'building_ao' }] });
        expect(items[2]).toMatchObject({ option: { key: 'models_3d' } });
    });
    it('lists a child only while its parent is on', () => {
        const resolve = available(switchOption('contours'), { key: 'contoursOpacity', kind: 'slider' });
        const off = tabItems('layers', resolve, nobodyOn, false);
        const on = tabItems('layers', resolve, (key) => key === 'contours', false);
        expect(off.map((item) => item.type)).toEqual(['sectionheader', 'tiles']);
        expect(on.map((item) => item.type)).toEqual(['sectionheader', 'tiles', 'row']);
    });
    it('leaves out a group with nothing available, and an unavailable option', () => {
        const items = tabItems('labels', available(switchOption('road_shields')), nobodyOn, false);
        expect(items).toEqual([
            { type: 'sectionheader', title: 'map_options_shields' },
            { type: 'tiles', options: [switchOption('road_shields')] }
        ]);
    });
    it('keeps the zoom thresholds behind one accordion until it is open', () => {
        const zooms: Option[] = [
            { key: 'city_min_zoom', kind: 'zoom' },
            { key: 'path_min_zoom', kind: 'zoom' }
        ];
        const closed = tabItems('display', available(...zooms), nobodyOn, false);
        expect(closed.map((item) => item.type)).toEqual(['sectionheader', 'accordion']);
        expect(closed[0]).toMatchObject({ title: ZOOM_GROUP });
        expect(closed[1]).toMatchObject({ open: false, options: zooms });
        const open = tabItems('display', available(...zooms), nobodyOn, true);
        expect(open.map((item) => item.type)).toEqual(['sectionheader', 'accordion', 'row', 'row']);
    });
});

describe('the card of a group', () => {
    it('gives the rows of a group their place in it, the tiles and headers none', () => {
        const resolve = available(
            switchOption('contours'),
            { key: 'contoursOpacity', kind: 'slider' },
            switchOption('lighting'),
            switchOption('models_3d', { description: 'trees' }),
            switchOption('label_occlusion', { description: 'hidden' })
        );
        const layers = tabItems('layers', resolve, (key) => key === 'contours', false);
        expect(layers.map((item) => item['position'])).toEqual([undefined, undefined, 'only']);
        const relief = tabItems('3d', resolve, nobodyOn, false);
        expect(relief.map((item) => item['position'])).toEqual([undefined, undefined, 'first', 'last']);
    });
    it('draws the zoom accordion and its thresholds as one card', () => {
        const zooms: Option[] = [
            { key: 'city_min_zoom', kind: 'zoom' },
            { key: 'path_min_zoom', kind: 'zoom' }
        ];
        expect(tabItems('display', available(...zooms), nobodyOn, false).map((item) => item['position'])).toEqual([undefined, 'only']);
        expect(tabItems('display', available(...zooms), nobodyOn, true).map((item) => item['position'])).toEqual([undefined, 'first', 'middle', 'last']);
    });
});

describe('itemsChange', () => {
    const header = (title: string): MapOptionItem<Option> => ({ type: 'sectionheader', title });
    const tiles = (...keys: string[]): MapOptionItem<Option> => ({ type: 'tiles', options: keys.map((key) => switchOption(key)) });
    const row = (key: string, expanded = false): MapOptionItem<Option> => ({ type: 'row', option: switchOption(key), expanded });

    it('is empty when the lists match, whatever the option objects', () => {
        const previous = [header('a'), tiles('x', 'y'), row('z')];
        const next = [header('a'), tiles('x', 'y'), row('z')];
        expect(itemsChange(previous, next)).toEqual({ start: 3, deleteCount: 0, insert: [] });
    });
    it('inserts a child row without touching the rest', () => {
        const previous = [header('a'), tiles('contours'), header('b'), row('z')];
        const next = [header('a'), tiles('contours'), row('contoursOpacity'), header('b'), row('z')];
        expect(itemsChange(previous, next)).toEqual({ start: 2, deleteCount: 0, insert: [next[2]] });
    });
    it('removes a child row', () => {
        const previous = [header('a'), row('contours'), row('contoursOpacity'), header('b')];
        const next = [header('a'), row('contours'), header('b')];
        expect(itemsChange(previous, next)).toEqual({ start: 2, deleteCount: 1, insert: [] });
    });
    it('replaces a row whose place in its card changed', () => {
        const alone: MapOptionItem<Option> = { type: 'row', option: switchOption('contours'), position: 'only' };
        const first: MapOptionItem<Option> = { ...alone, position: 'first' };
        const child: MapOptionItem<Option> = { type: 'row', option: switchOption('contoursOpacity'), position: 'last' };
        expect(itemsChange([header('a'), alone], [header('a'), first, child])).toEqual({ start: 1, deleteCount: 1, insert: [first, child] });
    });
    it('replaces a row whose description opened', () => {
        const previous = [header('a'), row('x'), row('y')];
        const next = [header('a'), row('x', true), row('y')];
        expect(itemsChange(previous, next)).toEqual({ start: 1, deleteCount: 1, insert: [next[1]] });
    });
    it('replaces everything that differs between the common ends', () => {
        const previous = [header('a'), row('x'), row('y'), row('w')];
        const next = [header('a'), row('x2'), row('w')];
        expect(itemsChange(previous, next)).toEqual({ start: 1, deleteCount: 2, insert: [next[1]] });
    });
    it('opens the zoom accordion in place', () => {
        const closed: MapOptionItem<Option> = { type: 'accordion', title: 'zoom', options: [], open: false };
        const open: MapOptionItem<Option> = { ...closed, open: true };
        const child = row('x');
        expect(itemsChange([header('a'), closed], [header('a'), open, child])).toEqual({ start: 1, deleteCount: 1, insert: [open, child] });
    });
});
