import { describe, expect, it } from 'vitest';
import type { MapMenuItem } from '~/mapModules/mapFeatures';
import { featureRows } from './mainMenuState';

const run = () => {};
const items: MapMenuItem[] = [
    { id: 'legend', title: 'Legend', section: 'map', run },
    { id: 'admin', title: 'Admin', icon: 'ph-polygon', section: 'map', checked: true, run },
    { id: 'web_server', title: 'Tile server', icon: 'ph-database', run },
    { id: 'gestures', title: 'Gestures', run },
    { id: 'trains', title: 'Trains', section: 'tools', run }
];

describe('featureRows', () => {
    it('keeps the items of the section', () => {
        expect(featureRows(items, 'map').map((row) => row.id)).toEqual(['admin']);
        expect(featureRows(items, 'tools').map((row) => row.id)).toEqual(['trains']);
    });

    it('an item without a section is an app item', () => {
        expect(featureRows(items, 'app').map((row) => row.id)).toEqual(['web_server']);
    });

    it('leaves out what the menu shows elsewhere: the legend switch and the gestures button', () => {
        const ids = ['map', 'tools', 'data', 'app'].flatMap((section) => featureRows(items, section as MapMenuItem['section']).map((row) => row.id));
        expect(ids).not.toContain('legend');
        expect(ids).not.toContain('gestures');
    });

    it('passes the switch state on, and nothing else of the item', () => {
        expect(featureRows(items, 'map')).toEqual([{ id: 'admin', title: 'Admin', icon: 'ph-polygon', checked: true }]);
    });
});
