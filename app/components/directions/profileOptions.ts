// What the travel mode bar and the option chips of the route planner show: the profiles, the chips of each and where a setting stands compared
// to what a route starts with. Logic only, the profile and the activity come in as arguments.
import { lc } from '~/helpers/locale';
import { defaultProfileCostingOptions, valhallaSettingIcon, valhallaSettingIsOn, valhallaSettingLevel } from '~/utils/routing';
import type { ValhallaProfile } from '~/utils/routing';
import { type ActivityTypes, USED_SETTINGS, settingDefaultValue } from './routeCosting';

type Options = { [key: string]: any };

/** The activities of a profile, as the settings popover lets the user pick one */
export const ACTIVITIES: { [profileId: string]: { value: string; icon: string }[] } = {
    pedestrian: [
        { value: 'normal', icon: 'ph-person-simple-walk' },
        { value: 'mountainairing', icon: 'ph-person-simple-hike' },
        { value: 'running', icon: 'ph-person-simple-run' },
        { value: 'trail', icon: 'ph-tree-evergreen' }
    ],
    bicycle: [
        { value: 'enduro', icon: 'ph-lightning' },
        { value: 'road', icon: 'ph-road-horizon' },
        { value: 'normal', icon: 'ph-bicycle' },
        { value: 'gravel', icon: 'ph-path' },
        { value: 'mountain', icon: 'ph-mountains' }
    ]
};

// the short names the option chips carry
const OPTION_LABELS = {
    use_highways: 'highways',
    use_tolls: 'tolls',
    use_roads: 'roads',
    use_hills: 'hills',
    non_network_penalty: 'off_network',
    weight: 'weight',
    avoid_bad_surfaces: 'surfaces',
    driveway_factor: 'driveways',
    step_penalty: 'steps'
};
// the chips of each profile: the settings a tap turns and a hold sets exactly
const PROFILE_OPTIONS: { [profile in ValhallaProfile]?: string[] } = {
    auto: ['use_highways', 'use_tolls'],
    motorcycle: ['use_highways', 'use_tolls'],
    bicycle: ['use_roads', 'use_hills', 'non_network_penalty', 'weight', 'avoid_bad_surfaces'],
    pedestrian: ['driveway_factor', 'use_hills', 'weight', 'step_penalty']
};

// `image` is what the system's segmented control draws for an icon-only segment (iOS)
export const PROFILE_CHOICES: { value: ValhallaProfile; icon: string; image: string }[] = [
    { value: 'auto', icon: 'ph-car', image: 'res://ph_car' },
    { value: 'motorcycle', icon: 'ph-motorcycle', image: 'res://ph_motorcycle' },
    { value: 'pedestrian', icon: 'ph-person-simple-walk', image: 'res://ph_person_simple_walk' },
    { value: 'bicycle', icon: 'ph-bicycle', image: 'res://ph_bicycle' }
];

/**
 * The travel mode bar: the profiles. A profile with a type of activity picked (hike, run, trail; gravel, enduro...) shows that type, its glyph and
 * its name, so what is chosen is read without opening its settings. The default type of a profile is the profile.
 */
export function profileChoices(activity: ActivityTypes) {
    return PROFILE_CHOICES.map((choice) => {
        const type = choice.value === 'pedestrian' ? activity.pedestrian : choice.value === 'bicycle' ? activity.bicycle : undefined;
        const picked = type && type !== 'normal' ? ACTIVITIES[choice.value]?.find((candidate) => candidate.value === type) : undefined;
        return { ...choice, icon: picked?.icon ?? choice.icon, title: picked ? lc(`ps_activity_${picked.value}`) : profileLabel(choice.value) };
    });
}

export function profileLabel(id: string) {
    switch (id) {
        case 'auto':
            return lc('car');
        case 'motorcycle':
            return lc('motorcycle');
        case 'pedestrian':
            return lc('walk');
        default:
            return lc('bicycle');
    }
}

// what a setting is at, and where it starts (what a route uses when it was never changed)
export function profileSettingValues(profileId: ValhallaProfile, options: Options, key: string, activity: ActivityTypes) {
    const defaultValue = defaultProfileCostingOptions[profileId]?.[key] ?? settingDefaultValue(profileId, key, activity, options);
    return { value: options[key] ?? defaultValue, defaultValue };
}

// a setting nobody changed is not in the profile's options: it is at the value a route starts with
export function effectiveOptions(profileId: ValhallaProfile, options: Options, key: string, activity: ActivityTypes) {
    return { [key]: options[key] ?? settingDefaultValue(profileId, key, activity, options) };
}

// a setting is changed when it is not what the profile starts with
function isSettingChanged(profileId: ValhallaProfile, options: Options, key: string, activity: ActivityTypes) {
    const startValue = defaultProfileCostingOptions[profileId]?.[key] ?? settingDefaultValue(profileId, key, activity, options);
    return options[key] !== undefined && options[key] !== startValue;
}

/** The settings of the profile the user changed from what it starts with */
export function changedSettings(profileId: ValhallaProfile, options: Options, activity: ActivityTypes) {
    return USED_SETTINGS[profileId].concat(USED_SETTINGS.common).filter((key) => isSettingChanged(profileId, options, key, activity));
}

/** The chips of the profile */
export function optionChips(profileId: ValhallaProfile, options: Options, activity: ActivityTypes) {
    return (PROFILE_OPTIONS[profileId] ?? []).map((key) => {
        const effective = effectiveOptions(profileId, options, key, activity);
        // on: turned up at all within its range, what a tap toggles; the meter is where it is in that range
        return { key, icon: valhallaSettingIcon[key], label: lc(OPTION_LABELS[key]), level: valhallaSettingLevel(key, profileId, effective), on: valhallaSettingIsOn(key, profileId, effective) };
    });
}
