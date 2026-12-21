import { get } from 'svelte/store';
import type { MassifMap, MassifSource } from '@nativescript-community/ui-massifmaps/api';
import type { MassifMap as MassifMapView } from '@nativescript-community/ui-massifmaps/ui';
import { peakFinderLook, peakFinderRealisticViewDistance, peakFinderViewDistanceMetres } from '~/stores/terrainStore';
import { type MapPos, fromPosition } from '~/utils/geo';

/** What the panorama modules share: `peakFinder.ts` sets it up and tears it down, the others read it. */
export interface PeakFinderSession {
    panorama: MassifMap;
    /** For what the surface API has no verb for: the effect and the surface shader. */
    panoramaView: MassifMapView;
    /** The live map's own source, shared by handle. */
    peaksSource: MassifSource;
    /** The live EYE position, not the camera focus nor the entry point: distances and bearings are measured from it. */
    viewpoint: MapPos;
    /** Where the camera is aimed at setup, and only that. */
    entryPosition: MapPos;
    /**
     * Ground height under the eye, metres, from the DEM: `camera().eyePosition()` carries no usable altitude.
     * The eye is this plus `peakFinderElevation`.
     */
    eyeGroundElevation: number;
}

export const session: PeakFinderSession = {
    panorama: null,
    panoramaView: null,
    peaksSource: null,
    viewpoint: null,
    entryPosition: null,
    eyeGroundElevation: 0
};

export function terrain() {
    return session.panorama?.terrain();
}

export function camera() {
    return session.panorama?.camera();
}

export function currentEye(): MapPos {
    const position = camera()?.eyePosition();
    return position ? fromPosition(position) : null;
}

export function isRealistic() {
    return get(peakFinderLook) === 'realistic';
}

/** Each look has its own: imagery is far costlier than ink, and the haze hides the cut anyway. */
export function viewDistanceMetres() {
    return get(isRealistic() ? peakFinderRealisticViewDistance : peakFinderViewDistanceMetres);
}
