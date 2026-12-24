// What the route planner asks Valhalla for and what it builds from the answer: the costing options of a profile, the alternatives, the
// route item the map and the sheet read. Logic only, what the panel's state decides (profile, activity) comes in as arguments.
import type { packageService } from '~/services/PackageService';
import { getDistance } from '~/helpers/geolib';
import type { Route, RouteInstruction, RouteProfile, RouteStats } from '~/models/Item';
import { activityFromRoute } from '~/utils/routeAnalysis/activity';
import { flatSpeedKmh } from '~/utils/routeAnalysis/speeds';
import { type MapPos, boundsOfPositions, isLocationOnPath, toPosition } from '~/utils/geo';
import { type ValhallaProfile, instructionsFromResult } from '~/utils/routing';

export type BicycleType = 'enduro' | 'road' | 'normal' | 'gravel' | 'mountain';
export type PedestrianType = 'normal' | 'mountainairing' | 'running' | 'trail';
/** What the user rides or walks as: it changes the speed and the defaults of some settings */
export interface ActivityTypes {
    pedestrian: PedestrianType;
    bicycle: BicycleType;
}

/** The settings of each profile a route is computed with */
export const USED_SETTINGS = {
    common: ['service_factor', 'service_penalty', 'use_living_streets', 'use_tracks', 'use_ferry'],
    pedestrian: ['walking_speed', 'weight', 'use_hills', 'max_hiking_difficulty', 'step_penalty', 'driveway_factor', 'walkway_factor', 'sidewalk_factor', 'alley_factor', 'use_roads'],
    bicycle: ['use_hills', 'weight', 'avoid_bad_surfaces', 'use_roads', 'cycling_speed', 'non_network_penalty', 'exclude_unpaved'],
    auto: ['use_highways', 'use_distance', 'use_tolls', 'alley_factor'],
    motorcycle: ['use_highways', 'use_tolls', 'use_trails']
};

function interpolate(coord1, coord2, t) {
    return [coord1[0] + (coord2[0] - coord1[0]) * t, coord1[1] + (coord2[1] - coord1[1]) * t];
}

export function computeStepsOnePass(coords, stepKm, totalLengthKm) {
    const startTime = Date.now();
    const steps = [];
    let cumulative = 0;
    let nextStepDist = stepKm;
    const levels = [100, 50, 10, 5, 1];
    for (let i = 0; i < coords.length - 1 && nextStepDist <= totalLengthKm; i++) {
        const a = coords[i];
        const b = coords[i + 1];
        const segLen = getDistance(a, b);

        while (nextStepDist <= cumulative + segLen) {
            const t = (nextStepDist - cumulative) / segLen;
            const point = interpolate(a, b, t);
            steps.push({
                geometry: {
                    type: 'Point',
                    coordinates: point
                },
                level: levels.findIndex((l) => (nextStepDist / 1000) % l === 0) + 1,
                distFromStart: nextStepDist,
                distFromStartStr: (nextStepDist / 1000).toFixed(),
                distToEnd: totalLengthKm - nextStepDist,
                distToEndStr: ((totalLengthKm - nextStepDist) / 1000).toFixed()
            });
            nextStepDist += stepKm;
        }
        cumulative += segLen;
    }
    DEV_LOG && console.log('computesteps', Date.now() - startTime);
    return steps;
}

export function routingResultToJSON(computed: Awaited<ReturnType<typeof packageService.computeRoute>>, costing_options, waypoints, positions: MapPos[]) {
    DEV_LOG && console.log('routingResultToJSON', waypoints);
    const instructions = instructionsFromResult(computed.instructions);
    const route = {
        costing_options,
        waypoints: waypoints.map((w) => {
            if (w.properties.showOnMap) {
                w.properties.index = isLocationOnPath({ lat: w.geometry.coordinates[1], lon: w.geometry.coordinates[0] }, positions, false, true, 50);
            }
            return w;
        }),
        totalTime: computed.totalTime,
        totalDistance: computed.totalDistance
    } as Route;

    return { route, instructions };
}

/** the type of bicycle as Valhalla names it */
export function bicycleTypeName(bicycleType: BicycleType) {
    switch (bicycleType) {
        case 'enduro':
        case 'mountain':
            return 'Mountain';
        case 'gravel':
            return 'Cross';
        case 'road':
            return 'Road';
        default:
            return 'Hybrid';
    }
}

function walkingSpeed(activity: ActivityTypes) {
    return flatSpeedKmh(activityFromRoute({ type: 'pedestrian', subtype: activity.pedestrian }));
}
function getBicycleSpeed(activity: ActivityTypes) {
    return flatSpeedKmh(activityFromRoute({ type: 'bicycle', subtype: activity.bicycle }));
}
function getBicycleUseHills(bicycleType: BicycleType) {
    switch (bicycleType) {
        case 'enduro':
        case 'mountain':
            return 1;
        case 'gravel':
        case 'road':
            return 0.5;
        default:
            return 0.25;
    }
}
function getPedestrianUseHills(pedestrianType: PedestrianType) {
    switch (pedestrianType) {
        case 'mountainairing':
            return 1;
        case 'trail':
            return 0.7;
        default:
            return 0.5;
    }
}
function getPedestrianStepPenalty(pedestrianType: PedestrianType) {
    switch (pedestrianType) {
        case 'running':
            return 130;
        case 'trail':
            // a runner of the trails takes the steps a trail has
            return 45;
        default:
            return 10;
    }
}
function getBicycleAvoidSurface(bicycleType: BicycleType) {
    switch (bicycleType) {
        case 'enduro':
            return 0;
        case 'mountain':
            return 0.25;
        case 'gravel':
            return 0.25;
        case 'road':
            return 0.75;
        default:
            return 0.5;
    }
}

/** What a setting is at when it was never changed */
export function settingDefaultValue(profile: ValhallaProfile, key: string, activity: ActivityTypes, currentOptions?) {
    switch (key) {
        case 'service_factor':
            return 1;
        case 'service_penalty':
            return 15;
        case 'use_living_streets':
            return 0.1;
        case 'use_tracks':
            return 0.5;
        case 'use_hills':
            return profile === 'bicycle' ? getBicycleUseHills(activity.bicycle) : getPedestrianUseHills(activity.pedestrian);
        case 'max_hiking_difficulty':
            // return pedestrian_type === 'mountainairing' ? 6 : 3;
            // always return 6 to ensure we use all available paths
            return 6;
        case 'step_penalty':
            return getPedestrianStepPenalty(activity.pedestrian);
        case 'driveway_factor':
            return 5;
        case 'use_ferry':
            return 0;
        case 'walkway_factor':
            return 1;
        case 'walking_speed':
            if (currentOptions?.hasOwnProperty('weight')) {
                return walkingSpeed(activity) * (1 - currentOptions['weight'] * 0.4);
            }
            return walkingSpeed(activity);
        case 'sidewalk_factor':
            return 1;
        case 'avoid_bad_surfaces':
            return profile === 'bicycle' ? getBicycleAvoidSurface(activity.bicycle) : 0.25;
        case 'use_roads':
            return 0.25;
        case 'non_network_penalty':
            return 0;
        case 'cycling_speed':
            if (currentOptions?.hasOwnProperty('weight')) {
                return getBicycleSpeed(activity) * (1 - currentOptions['weight'] * 0.4);
            }
            return getBicycleSpeed(activity);
        case 'use_highways':
            return 0.5;
        case 'use_distance':
            return 0;
        case 'use_tolls':
            return 0.5;
        case 'alley_factor':
            return profile === 'auto' ? 1 : 2;
        case 'use_trails':
            return 0;
        case 'bicycle_type':
            return bicycleTypeName(activity.bicycle);
        case 'weight':
            return 0;
        case 'exclude_unpaved':
            return false;
    }
}

/**
 * The costing options of a route: what is shared, then what the profile was saved with, then what this compute asks for,
 * every setting of the profile left over at its default.
 */
export function buildCostingOptions(profile: ValhallaProfile, activity: ActivityTypes, shared: object, saved: object, options: object) {
    const costing_options: { [profile: string]: { [key: string]: any } } = {
        [profile]: Object.assign({}, shared, saved, options || {})
    };

    if (profile === 'bicycle') {
        costing_options[profile]['bicycle_type'] = bicycleTypeName(activity.bicycle);
    }
    const profile_used_settings = USED_SETTINGS[profile].concat(USED_SETTINGS.common);
    profile_used_settings.forEach((key) => {
        if (!costing_options[profile].hasOwnProperty(key)) {
            costing_options[profile][key] = settingDefaultValue(profile, key, activity, costing_options[profile]);
        }
    });
    return costing_options;
}

/** The routes computed together when alternatives are asked for: the first is the profile as it is, the others a colored variant. */
export function alternativeRouteOptions(profile: ValhallaProfile): { [option: string]: any; style?: { color: string } }[] {
    if (profile === 'bicycle') {
        return [
            {},
            { shortest: true, style: { color: '#5994e0' } },
            { avoid_bad_surfaces: 1, use_hills: 1, use_roads: 1, non_network_penalty: 0, style: { color: '#AD5FC4' } },
            { avoid_bad_surfaces: 1, use_hills: 0, use_roads: 1, non_network_penalty: 25, style: { color: '#5FC476' } },
            { avoid_bad_surfaces: 1, use_hills: 1, use_roads: 0, non_network_penalty: 50, style: { color: '#C49F5F' } }
        ];
    }
    if (profile === 'pedestrian') {
        return [
            {},
            { shortest: true, style: { color: '#5994e0' } },
            // very steep
            { use_roads: 0, use_hills: 1, style: { color: '#AD5FC4' } },
            // least steep
            { use_roads: 0, use_hills: 0.4, step_penalty: 60, style: { color: '#5FC476' } }
        ];
    }
    return [
        {},
        { shortest: true, style: { color: '#5994e0' } },
        { shortest: false, use_tolls: 1, use_highways: 1, style: { color: '#AD5FC4' } },
        { shortest: false, use_tolls: 0, use_highways: 1, style: { color: '#5FC476' } },
        { shortest: false, use_highways: 0, style: { color: '#C49F5F' } }
    ];
}

/** The feature of a computed route: its geometry is only parsed when something reads it. */
export function buildRouteItem({
    activity,
    name,
    positions,
    profile,
    route,
    style
}: {
    activity: ActivityTypes;
    name: string;
    positions: MapPos[];
    profile: ValhallaProfile;
    route: { route: Route; instructions: RouteInstruction[]; stats?: RouteStats; profile?: RouteProfile };
    style?: { color: string };
}) {
    const id = Date.now();
    const item: any = {
        type: 'Feature',
        _parsedRoute: route.route,
        _parsedInstructions: route.instructions,
        _parsedStats: route.stats,
        _parsedProfile: route.profile,
        get stats() {
            return this._parsedStats;
        },
        get instructions() {
            return this._parsedInstructions;
        },
        get route() {
            return this._parsedRoute;
        },
        get profile() {
            return this._parsedProfile;
        },
        properties: {
            name,
            hasRealName: false,
            class: profile,
            id,
            zoomBounds: boundsOfPositions(positions),
            route: {
                ...route.route,
                type: profile,
                subtype: profile === 'pedestrian' ? activity.pedestrian : profile === 'bicycle' ? activity.bicycle : undefined
            },
            ...(style ? { style: { color: style.color } } : {}),
            ...(route.profile ? { profile: { dplus: route.profile.dplus, dmin: route.profile.dmin } } : {})
        },
        _geometry: JSON.stringify({ type: 'LineString', coordinates: positions.map(toPosition) }),
        get geometry() {
            if (!this._parsedGeometry) {
                this._parsedGeometry = JSON.parse(this._geometry);
            }
            return this._parsedGeometry;
        },
        toJSON() {
            return { type: this.type, id: this.id, properties: this.properties, geometry: this.geometry, stats: this.stats, route: this.route, instructions: this.instructions };
        }
    };
    return item;
}
