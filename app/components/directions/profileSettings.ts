// What the profile settings popover of the route planner shows (COMPONENTS.md, "Profile settings popover"): the sections of a profile, and for a
// setting the slider it is drawn with, where it stands, its value with its unit and whether it was changed. Logic only, tested next to it.
import { getValhallaSettings } from '~/utils/routing';
import type { ValhallaProfile } from '~/utils/routing';

export interface SettingSection {
    /** the strings are `ps_section_<id>` */
    id: string;
    /** a Phosphor glyph */
    icon: string;
    keys: string[];
}

const PATHS_WALK = ['use_tracks', 'walkway_factor', 'sidewalk_factor', 'use_living_streets'];
const PROFILE_SECTIONS: { [profile in ValhallaProfile]?: SettingSection[] } = {
    pedestrian: [
        { id: 'pace', icon: 'ph-timer', keys: ['walking_speed', 'weight'] },
        { id: 'terrain', icon: 'ph-mountains', keys: ['use_hills', 'max_hiking_difficulty', 'step_penalty'] },
        { id: 'paths', icon: 'ph-footprints', keys: PATHS_WALK },
        { id: 'roads_ferries', icon: 'ph-road-horizon', keys: ['use_roads', 'driveway_factor', 'alley_factor', 'service_factor', 'service_penalty', 'use_ferry'] }
    ],
    bicycle: [
        { id: 'pace_load', icon: 'ph-timer', keys: ['cycling_speed', 'weight'] },
        { id: 'terrain_surfaces', icon: 'ph-mountains', keys: ['use_hills', 'avoid_bad_surfaces', 'exclude_unpaved'] },
        { id: 'roads', icon: 'ph-road-horizon', keys: ['use_roads', 'non_network_penalty', 'service_factor', 'service_penalty', 'use_ferry'] },
        { id: 'paths', icon: 'ph-footprints', keys: ['use_tracks', 'use_living_streets'] }
    ],
    auto: [
        { id: 'main_roads', icon: 'ph-road-horizon', keys: ['use_highways', 'use_tolls', 'use_distance'] },
        { id: 'small_roads', icon: 'ph-signpost', keys: ['alley_factor', 'service_factor', 'service_penalty', 'use_living_streets', 'use_tracks', 'use_ferry'] }
    ],
    motorcycle: [
        { id: 'main_roads', icon: 'ph-road-horizon', keys: ['use_highways', 'use_tolls'] },
        { id: 'small_roads', icon: 'ph-signpost', keys: ['use_trails', 'service_factor', 'service_penalty', 'use_living_streets', 'use_tracks', 'use_ferry'] }
    ]
};

export function profileSections(profile: ValhallaProfile): SettingSection[] {
    return PROFILE_SECTIONS[profile] ?? [];
}

/** A factor or a penalty is the more wanted the lower it is: its slider is drawn reversed, so the right end always means more wanted. */
export function isReversed(key: string) {
    return key.endsWith('_factor') || key.endsWith('_penalty');
}

/** The step of the slider of a setting, in the unit of the setting. */
export function settingStep(key: string): number {
    if (key === 'walking_speed' || key === 'cycling_speed') {
        return 0.5;
    }
    if (key === 'max_hiking_difficulty' || key.endsWith('_penalty')) {
        return 1;
    }
    if (key.endsWith('_factor')) {
        return 0.1;
    }
    if (key === 'avoid_bad_surfaces') {
        return 0.25;
    }
    if (key === 'use_hills' || key === 'use_tracks') {
        return 0.1;
    }
    return 0.05;
}

interface SliderScale {
    min: number;
    max: number;
    step: number;
    /** the native slider works in whole steps: the range is scaled by this */
    factor: number;
    reversed: boolean;
}

/** The slider of a setting, null for a switch. */
export function settingScale(key: string): SliderScale | null {
    const settings = getValhallaSettings(key, undefined);
    if (settings.type === 'switch' || Array.isArray(settings)) {
        return null;
    }
    const step = settingStep(key);
    return { min: settings.min, max: settings.max, step, factor: step >= 1 ? 1 : Math.round(1 / step), reversed: isReversed(key) };
}

function roundTo(value: number, decimals: number) {
    const power = 10 ** decimals;
    return Math.round(value * power) / power;
}

/** What the native slider is set to for a value of the setting (whole steps, the right end is the more wanted one). */
export function toSliderValue(key: string, value: number): number {
    const scale = settingScale(key);
    const inRange = Math.min(scale.max, Math.max(scale.min, value));
    return Math.round((scale.reversed ? scale.min + scale.max - inRange : inRange) * scale.factor);
}

/** The value of the setting for what the native slider says. */
export function fromSliderValue(key: string, sliderValue: number): number {
    const scale = settingScale(key);
    const raw = sliderValue / scale.factor;
    return roundTo(scale.reversed ? scale.min + scale.max - raw : raw, (String(scale.step).split('.')[1] ?? '').length);
}

/** Where a value is on the track, 0 to 1, the more wanted the further right: the tick of the default. */
export function settingPosition(key: string, value: number): number {
    const scale = settingScale(key);
    const inRange = Math.min(scale.max, Math.max(scale.min, value));
    return (scale.reversed ? scale.max - inRange : inRange - scale.min) / (scale.max - scale.min);
}

/** A number with at most `decimals`, at least one: `4.5`, `1.0`, `0.25`. */
function trimDecimals(value: number, decimals: number) {
    const text = roundTo(value, decimals).toFixed(decimals);
    return text.replace(/(\.\d)0+$/, '$1');
}

/** The value of a setting as its chip says it, with its unit. */
export function formatSettingValue(key: string, value: number): string {
    const text = (() => {
        if (key === 'walking_speed' || key === 'cycling_speed') {
            return `${trimDecimals(value, 1)} km/h`;
        }
        if (key === 'max_hiking_difficulty') {
            return `T${Math.round(value)}`;
        }
        if (key.endsWith('_factor')) {
            return `×${trimDecimals(value, 1).replace(/\.0$/, '')}`;
        }
        if (key.endsWith('_penalty')) {
            return String(Math.round(value));
        }
        if (key === 'avoid_bad_surfaces') {
            return trimDecimals(value, 2).replace(/\.0$/, '');
        }
        return trimDecimals(value, key === 'use_hills' || key === 'use_tracks' ? 1 : 2);
    })();
    return text.replace('-', '−');
}

/** The word under each end of the slider: the strings `ps_<word>`, or the text itself (`literal`). */
export function settingCaptions(key: string): { left: string; right: string; literal: boolean } {
    if (key === 'walking_speed' || key === 'cycling_speed') {
        return { left: 'slow', right: 'fast', literal: false };
    }
    if (key === 'weight') {
        return { left: 'light', right: 'heavy', literal: false };
    }
    if (key === 'max_hiking_difficulty') {
        return { left: 'T1', right: 'T6', literal: true };
    }
    if (key === 'avoid_bad_surfaces') {
        return { left: 'tolerate', right: 'avoid', literal: false };
    }
    return { left: 'avoid', right: 'prefer', literal: false };
}

export interface SettingRow {
    key: string;
    kind: 'slider' | 'switch';
    value: number | boolean;
    changed: boolean;
    /** the chip, a slider only */
    valueText: string;
    /** the native slider's value and range, a slider only */
    slider: { min: number; max: number; step: number; value: number };
    /** 0 to 1 */
    defaultPosition: number;
}

/** A row of the popover for the value a setting has and the one it starts with. */
export function buildSettingRow(key: string, value: number | boolean, defaultValue: number | boolean): SettingRow {
    const scale = settingScale(key);
    if (!scale) {
        return { key, kind: 'switch', value: !!value, changed: !!value !== !!defaultValue, valueText: '', slider: null, defaultPosition: 0 };
    }
    const numeric = Number(value);
    const numericDefault = Number(defaultValue);
    return {
        key,
        kind: 'slider',
        value: numeric,
        changed: Math.abs(numeric - numericDefault) > scale.step / 100,
        valueText: formatSettingValue(key, numeric),
        slider: { min: Math.round(scale.min * scale.factor), max: Math.round(scale.max * scale.factor), step: Math.max(Math.round(scale.step * scale.factor), 1), value: toSliderValue(key, numeric) },
        defaultPosition: settingPosition(key, numericDefault)
    };
}
