// What a loop asks of the costing, on top of the settings of the profile: where the activity wants to go, and how much it likes the hills
// when a climb is asked. Tuned on Rhone-Alpes with the loop generator of the SDK's examples. Pure: nothing here may import NativeScript.
import type { LoopProfile } from '~/features/loops/loopRequest';

/** The share of a hill-loving costing the activity takes at most: a road bike on a 50% path is a fall, not a climb. */
const MAX_USE_HILLS: { [activity: string]: number } = { road: 0.5, gravel: 0.6, normal: 0.6, enduro: 0.8, mountain: 0.8 };
/** m of climb per km at which the costing stops caring about the grade */
const FULL_HILLS_GAIN_PER_KM = 30;

/** How much the costing prefers compacted ground, dirt, gravel and paths over what the profile alone would take. */
const UNPAVED_PREFERENCE: { [profile in LoopProfile]: { [activity: string]: number } } = {
    pedestrian: { normal: 0.2, running: 0.2, trail: 0.9, mountainairing: 1 },
    bicycle: { road: 0, normal: 0, gravel: 0.8, enduro: 0.8, mountain: 0.8 }
};

export interface LoopCostingParams {
    profile: LoopProfile;
    /** the type of activity picked for the profile: `road`, `gravel`, `mountainairing`... */
    activity: string;
    length: number;
    /** meters of climb asked, 0 for any */
    gainTarget: number;
}

export interface LoopCostingOverrides {
    unpaved_preference: number;
    exclude_unpaved?: boolean;
    use_hills?: number;
}

export function loopCostingOverrides({ activity, gainTarget, length, profile }: LoopCostingParams): LoopCostingOverrides {
    const overrides: LoopCostingOverrides = { unpaved_preference: UNPAVED_PREFERENCE[profile][activity] ?? 0 };
    if (profile === 'bicycle' && activity === 'road') {
        overrides.exclude_unpaved = true;
    }
    if (gainTarget > 0) {
        const wanted = Math.min(gainTarget / length / FULL_HILLS_GAIN_PER_KM, 1);
        overrides.use_hills = profile === 'bicycle' ? Math.min(wanted, MAX_USE_HILLS[activity] ?? 1) : wanted;
    }
    return overrides;
}
