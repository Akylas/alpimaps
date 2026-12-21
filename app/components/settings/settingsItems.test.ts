import { writable } from 'svelte/store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDescription, getTitle, itemTemplateSelector, sharedSettingItem, storeSlider, storeSwitch, unitStore } from './settingsItems';

const { saved, unitsSettings } = vi.hoisted(() => ({ saved: {} as Record<string, string>, unitsSettings: {} as Record<string, string> }));

vi.mock('@nativescript/core', () => ({ ApplicationSettings: { setString: (key: string, value: string) => (saved[key] = value) } }));
vi.mock('~/helpers/locale', () => ({ lc: (key: string) => key }));
vi.mock('~/utils/constants', () => ({ SETTINGS_UNITS: 'units' }));
vi.mock('~/variables', () => ({ unitsSettings }));

describe('itemTemplateSelector', () => {
    it('gives a slider its own row and a prompt the default one', () => {
        expect(itemTemplateSelector({ type: 'slider' })).toBe('slider');
        expect(itemTemplateSelector({ type: 'prompt' })).toBe('default');
        expect(itemTemplateSelector({ type: 'switch' })).toBe('switch');
    });

    it('picks the icon row for a typeless row with an icon', () => {
        expect(itemTemplateSelector({ icon: 'ph-clock' })).toBe('leftIcon');
        expect(itemTemplateSelector({})).toBe('default');
    });
});

describe('unitStore', () => {
    beforeEach(() => {
        Object.keys(unitsSettings).forEach((key) => delete unitsSettings[key]);
    });

    it('writes a unit in the json setting and takes it out on reset', () => {
        const store = unitStore('distance');
        store.set('km');
        expect(JSON.parse(saved.units)).toEqual({ distance: 'km' });
        store.reset();
        expect(JSON.parse(saved.units)).toEqual({});
    });
});

describe('storeSlider', () => {
    it('shows the value of the store, through the formatter when there is one', () => {
        const store = Object.assign(writable(5), { defaultValue: 2, reset: () => {} });
        const plain = storeSlider(store, 'size', 0, 10, 1);
        expect(plain.default).toBe(2);
        expect(plain.rightValue()).toBe('5');
        expect(storeSlider(store, 'size', 0, 10, 1, (value) => value + ' px').rightValue()).toBe('5 px');
    });
});

describe('sharedSettingItem', () => {
    it('turns a switch row into a switch that reads its store', () => {
        const store = writable(true);
        expect(sharedSettingItem({ type: 'switch', title: 'dark', description: 'desc', store } as any)).toMatchObject({ type: 'switch', key: 'dark', value: true, store });
    });

    it('shows the title of the selected option of a segment', () => {
        const store = writable('b');
        const item = sharedSettingItem({
            type: 'segment',
            title: 'look',
            store,
            options: [
                { value: 'a', title: 'A' },
                { value: 'b', title: 'B' }
            ]
        } as any);
        expect(item).toMatchObject({ valueType: 'string' });
        expect((item as any).rightValue()).toBe('B');
        store.set('c');
        expect((item as any).rightValue()).toBe('c');
    });

    it('keeps the description of a slider and drops a row it does not know', () => {
        const store = Object.assign(writable(1), { defaultValue: 1, reset: () => {} });
        expect(sharedSettingItem({ type: 'slider', title: 'size', description: 'desc', store, min: 0, max: 2, step: 1 } as any)).toMatchObject({ type: 'slider', description: 'desc' });
        expect(sharedSettingItem({ type: 'suntime' } as any)).toBeNull();
    });
});

describe('getTitle / getDescription', () => {
    it('names an api key row after its token and invites to set an empty one', () => {
        expect(getTitle({ id: 'token', token: 'maptiler' })).toBe('maptiler');
        expect(getDescription({ id: 'token', value: '' })).toBe('click_to_set_key');
        expect(getDescription({ id: 'token', value: 'abc' })).toBe('abc');
    });

    it('calls a description given as a function with its item', () => {
        const item = { id: 'x', title: 'T', description: (self: { id: string }) => self.id + '!' };
        expect(getTitle(item)).toBe('T');
        expect(getDescription(item)).toBe('x!');
    });
});
