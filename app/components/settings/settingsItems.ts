import { ApplicationSettings } from '@nativescript/core';
import { get } from 'svelte/store';
import type { PeakFinderSettingRow } from '~/components/peaks/peakFinderSettingRows';
import { lc } from '~/helpers/locale';
import type { SettingsStore } from '~/stores/settingsStore';
import { SETTINGS_UNITS } from '~/utils/constants';
import { unitsSettings } from '~/variables';

// the shared page opens a popover for a slider and a prompt: here a slider is its own row, with the slider in it
export function itemTemplateSelector(item: { type?: string; icon?: string }) {
    if (item.type === 'slider') {
        return 'slider';
    }
    if (item.type) {
        return item.type === 'prompt' ? 'default' : item.type;
    }
    return item.icon ? 'leftIcon' : 'default';
}

// units live in a single json setting, hence this set/reset shim; `variables.ts` reloads them
// on the `units` key change
export function unitStore(key: string) {
    function save() {
        ApplicationSettings.setString(SETTINGS_UNITS, JSON.stringify(unitsSettings));
    }
    return {
        set(value) {
            unitsSettings[key] = value;
            save();
        },
        reset() {
            delete unitsSettings[key];
            save();
        }
    };
}

// map modules read these values through their stores: writing the raw key would persist without
// notifying them. `BaseSettingsPage` writes `item.store` when there is one
export function storeSlider(store: SettingsStore<number>, title: string, min: number, max: number, step: number, formatter?: (value: number) => string, description?: string) {
    return {
        id: 'setting',
        type: 'slider',
        key: title,
        title,
        description,
        store,
        default: store.defaultValue,
        min,
        max,
        step,
        formatter,
        valueFormatter: formatter,
        currentValue: () => get(store),
        rightValue: () => (formatter ? formatter(get(store)) : get(store) + '')
    };
}

export const ROUTE_FEATURE_PAGE = 'route_feature:';

export function storeSwitch(store: SettingsStore<boolean>, title: string, description?: string) {
    return { type: 'switch', key: title, title, description, store, value: get(store) };
}

export function sharedSettingItem(row: PeakFinderSettingRow) {
    switch (row.type) {
        case 'sectionheader':
            return { type: 'sectionheader', title: row.title };
        case 'switch':
            return storeSwitch(row.store, row.title, row.description);
        case 'slider':
            return { ...storeSlider(row.store, row.title, row.min, row.max, row.step, row.format), description: row.description };
        case 'segment':
            return {
                id: 'setting',
                key: row.title,
                title: row.title,
                description: row.description,
                store: row.store,
                valueType: 'string',
                currentValue: () => get(row.store),
                rightValue: () => row.options.find((option) => option.value === get(row.store))?.title ?? get(row.store),
                values: row.options.map((option) => ({ title: option.title, value: option.value }))
            };
        default:
            return null;
    }
}

export function getTitle(item) {
    switch (item.id) {
        case 'token':
            return lc(item.token);
        default:
            return item.title;
    }
}

export function getDescription(item) {
    switch (item.id) {
        case 'token':
            return item.value || lc('click_to_set_key');
        default:
            return typeof item.description === 'function' ? item.description(item) : item.description;
    }
}
