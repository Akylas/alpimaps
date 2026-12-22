import { ApplicationSettings, Color } from '@nativescript/core';
import { type RouteInstruction, RoutingAction } from '~/models/Item';

export type ValhallaProfile = 'car' | 'auto' | 'bus' | 'bicycle' | 'pedestrian' | 'truck' | 'motorcycle';

/** `action` is the enum's ORDINAL (`getInstructionsJSON` casts it to int), which lines up with `RoutingAction`. */
export interface RawInstruction {
    action: RoutingAction;
    pointIndex: number;
    streetName: string;
    instruction: string;
    turnAngle: number;
    azimuth: number;
    distance: number;
    time: number;
}

/**
 * Takes the maneuver list, read once as `instructionsJSON`: the RoutingResult is destroyed with its delivery.
 * `mapIndex` remaps point indices for polylines that are not the result's own; null drops the maneuver.
 */
export function instructionsFromResult(raw: RawInstruction[], mapIndex?: (pointIndex: number) => number): RouteInstruction[] {
    const instructions: RouteInstruction[] = [];
    for (const instruction of raw ?? []) {
        const pointIndex = mapIndex ? mapIndex(instruction.pointIndex) : instruction.pointIndex;
        if (pointIndex === null || pointIndex === undefined) {
            continue;
        }
        instructions.push({
            a: instruction.action,
            az: Math.round(instruction.azimuth),
            dist: instruction.distance,
            time: instruction.time,
            index: pointIndex,
            angle: Math.round(instruction.turnAngle),
            name: instruction.streetName !== '' ? instruction.streetName : undefined,
            inst: instruction.instruction
        });
    }
    return instructions;
}

export const valhallaSettingIcon = {
    driveway_factor: 'ph-road-horizon',
    use_roads: 'ph-road-horizon',
    use_hills: 'ph-mountains',
    use_highways: 'ph-road-horizon',
    use_tolls: 'ph-coins',
    non_network_penalty: 'ph-signpost',
    weight: 'ph-barbell',
    avoid_bad_surfaces: 'ph-traffic-cone',
    step_penalty: 'ph-stairs',
    use_tracks: 'ph-footprints',
    use_ferry: 'ph-sailboat'
};

export const Profiles: { [key in 'auto' | 'bicycle' | 'pedestrian' | 'motorcycle']: { icon: string; fontFamily?: string } } = {
    auto: {
        icon: 'mdi-car'
    },
    // car:{
    //     icon:'mdi-car',
    // },
    motorcycle: {
        icon: 'mdi-motorbike'
    },
    pedestrian: {
        icon: 'alpimaps-directions_walk',
        fontFamily: 'app'
    },
    bicycle: {
        icon: 'alpimaps-touring',
        fontFamily: 'app'
    }
    // ,bus: {
    //     icon:'mdi-bus',
    //     fontFamily:'app',
    // },truck: {
    //     icon:'mdi-truck',
    // }
};

export function valhallaSettingColor(key: string, profile: string, options: any, baseColor = 'white') {
    try {
        if (options[profile]) {
            options = options[profile];
        }
        const settings = getValhallaSettings(key, options[key]);
        if (Array.isArray(settings)) {
            const index = Math.max(settings.indexOf(options[key]), 0);
            return new Color(baseColor).setAlpha(((index + 1) / settings.length) * 255).hex;
        } else {
            const min = Math.max(0, settings.min);
            const max = Math.min(1, settings.max);
            const value = Math.min(Math.max(options[key], 0), 1);
            let perc = ((value || min) - min) / (max - min);
            if (key.endsWith('_factor') || key.endsWith('_penalty')) {
                perc = 1 - perc;
            }
            return new Color(baseColor).setAlpha(perc * 200 + 55).hex;
        }
    } catch (error) {
        console.error(key, error, error.stack);
    }
}

/** How far a setting is turned within its own range (`getValhallaSettings`), 0 to 1: the meter of its chip. A factor or a penalty is the other way round, the lower it is the more the route wants it. */
export function valhallaSettingLevel(key: string, profile: string, options: any) {
    const values = options[profile] ?? options;
    const settings = getValhallaSettings(key, values[key]);
    if (Array.isArray(settings)) {
        return (Math.max(settings.indexOf(values[key]), 0) + 1) / settings.length;
    }
    if (settings.type === 'switch') {
        return values[key] ? 1 : 0;
    }
    const reversed = key.endsWith('_factor') || key.endsWith('_penalty');
    const { min, max } = settings;
    const level = Math.min(Math.max(((values[key] ?? min) - min) / (max - min), 0), 1);
    return reversed ? 1 - level : level;
}

/** A setting is on when it is turned up at all within its range: at its off value (the minimum, the maximum for a factor or a penalty) it is off. */
export function valhallaSettingIsOn(key: string, profile: string, options: any) {
    return valhallaSettingLevel(key, profile, options) > 0;
}

/** What a tap on the chip of a setting sets: the off value when it is on, the on value (the other end of its range) when it is off. */
export function valhallaSettingToggled(key: string, profile: string, options: any) {
    const values = options[profile] ?? options;
    const settings = getValhallaSettings(key, values[key]);
    if (settings.type === 'switch') {
        return !values[key];
    }
    const reversed = key.endsWith('_factor') || key.endsWith('_penalty');
    const on = valhallaSettingIsOn(key, profile, options);
    // off goes to the off end: the maximum for a factor or a penalty, the minimum for the others
    return on ? (reversed ? settings.max : settings.min) : reversed ? settings.min : settings.max;
}

export const valhallaSettings = {
    max_hiking_difficulty: {
        min: 1,
        max: 6
    },
    exclude_unpaved: {
        type: 'switch'
    },
    // bicycle_type: ['Road', 'Hybrid', 'Mountain'],
    // pedestrian_type: ['normal', 'mountaineer'],
    walking_speed: {
        min: 1,
        max: 20
    },
    cycling_speed: {
        min: 1,
        max: 100
    }
};
export function getValhallaSettings(key, value) {
    let settings = valhallaSettings[key];
    if (!settings) {
        if (key.endsWith('_factor') || key.endsWith('_penalty')) {
            settings = {
                min: 0,
                max: 20
            };
        } else if (key === 'use_tracks' || key === 'use_hills') {
            settings = {
                min: -20,
                max: 1
            };
        } else if (key === 'avoid_bad_surfaces') {
            settings = {
                min: 0,
                max: 20
            };
        } else {
            settings = {
                min: 0,
                max: 1
            };
        }
    }
    if (settings.type === 'switch') {
        settings = JSON.parse(JSON.stringify(settings));
        settings.value = value || false;
    }
    return settings;
}

export function getSavedProfile(profile: string, key: string, defaultValue?: any) {
    return JSON.parse(ApplicationSettings.getString(`profile_${profile}_${key}`, 'false')) || defaultValue;
}
export function removeSavedProfile(profile: string, key: string) {
    return ApplicationSettings.remove(`profile_${profile}_${key}`);
}
export function savedProfile(profile: string, key: string, value) {
    // DEV_LOG && console.log('savedProfile', profile, key, value);
    return ApplicationSettings.setString(`profile_${profile}_${key}`, JSON.stringify(value));
}
export const defaultProfileCostingOptions = {
    pedestrian: {
        driveway_factor: 20,
        walkway_factor: 0.8,
        use_tracks: 1,
        sidewalk_factor: 10
    },
    bicycle: { use_roads: 0.4, use_tracks: 0, non_network_penalty: 15, exclude_unpaved: false },
    auto: { use_tolls: 1, use_highways: 1 },
    motorcycle: { use_tolls: 1, use_trails: 0 }
};

export const surfaceColors = {
    highway: '#E6C264',
    track: '#AD9067',
    sac_scale_1: '#C9C1B2',
    sac_scale_2: '#C9C1B2',
    sac_scale_3: '#C9C1B2',
    sac_scale_4: '#A6AF8F',
    sac_scale_5: '#A6AF8F',
    sac_scale_6: '#A6AF8F',
    steps: '#CAD0D7',
    road: '#A4ACB7',
    street: '#B9C2C8',
    cycleway: '#65AAA2',
    paved_smooth: '#8B939E',
    paved_rough: '#8B857B',
    paved: '#D7D7D7',
    gravel: '#A89070',
    dirt: '#BA915E',
    path: '#A6AF8F',
    compacted: '#BA915E'
};
