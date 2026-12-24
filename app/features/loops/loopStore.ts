// The loops the panel found, for the pager over the map that shows them. Pure: nothing here may import NativeScript.
import { writable } from 'svelte/store';
import type { LoopLens } from '~/features/loops/loopLens';
import type { Loop, LoopProfile } from '~/features/loops/loopRequest';
import type { RouteProfile, RouteStats } from '~/models/Item';

/** What is read from the map of a loop once it is found: its elevation profile and the surfaces it runs on. */
export interface LoopAnalysis {
    profile?: RouteProfile;
    stats?: RouteStats;
}

export interface LoopResults {
    loops: Loop[];
    /** index of the loop the map highlights and the pager shows */
    focused: number;
    profile: LoopProfile;
    /** the type of activity of the profile: `road`, `gravel`, `mountainairing`... */
    activity: string;
    /** the length asked for, km */
    asked: number;
    /** the climb asked for, m, 0 for any */
    gainTarget: number;
    /** `round_trip` warnings: why the loops are not what was asked for */
    warnings: number[];
    /** by rank: they come one loop after the other, once the loops are shown */
    analysis: { [rank: number]: LoopAnalysis };
}

/** Nothing while no loop is shown. */
export const loopResults = writable<LoopResults | null>(null);

/** While the panel is on screen: the route planner and the loops do not run together. */
export const loopPanelOpen = writable(false);

/** How the loop on the map is coloured: by its grade, its surface, its climbs. */
export const loopLens = writable<LoopLens>('none');
