import type { MassifMap } from '@nativescript-community/ui-massifmaps/api';
import { derived, get, writable } from 'svelte/store';
import { currentRealTheme, isDarkTheme, isEInk } from '~/helpers/theme';
import { getMapContext } from '~/mapModules/MapModule';
import { mapFollowsDarkMode } from '~/stores/mapStore';
import { type PeakFinderSkyContext, skyMoment } from '~/mapModules/features/peakFinderCelestial';
import { setupPeakFinderStars, teardownPeakFinderStars } from '~/mapModules/features/peakFinderStars';
import { argb } from '~/mapModules/terrain/atmosphere';
import { PANORAMA_LIGHT_STOPS, skyAt } from '~/mapModules/terrain/skyShaders';
import { peakFinderActive, skyTime, terrain3dActive, terrainCelestial, terrainStars } from '~/stores/terrainStore';
import { type SunPosition, sunEvents, sunPositionAt } from '~/utils/astronomy/sun';
import { fromPosition } from '~/utils/geo';
import { screenHeightDips } from '~/variables';

// The real sun of `skyTime` over where the 3D map looks: what lights it, tints its sky and fog, and (with the star layer)
// fills its sky. The sky, fog and light calls are the peak finder's (`terrain/atmosphere`, `skyShaders`); this is the sun
// and the clock, and the star layer of the panorama borrowed for the main map.

/** The sun moves a quarter of a degree a minute: a minute is under a tenth of one. */
const CLOCK_MS = 60000;
/** Under it the stars show against the sky, over it the chart's ink on a pale one. */
const DARK_BELOW = 0;
/** The vertical field the star clicks are sized for: the map's own is not read. */
const FIELD_OF_VIEW_Y = 45;

/** The rise and set of the day drawn, for the sheet's time row. ms, or null. */
export const terrainSunTimes = writable<{ rise: number; set: number }>({ rise: null, set: null });

function lookedAt() {
    const position = getMapContext()?.getMap?.()?.camera()?.position();
    return position ? fromPosition(position) : null;
}

/** Whether the 3D map is drawn by the sun: the look is on, the map is in 3D, and there is a colour to draw (not e-ink). */
export function celestialOn() {
    return get(terrainCelestial) && get(terrain3dActive) && !isEInk;
}

/** Where the sun is over the point looked at, at the chosen moment; null when the look is off. */
export function celestialSun(): SunPosition | null {
    if (!celestialOn()) {
        return null;
    }
    const place = lookedAt();
    return place ? sunPositionAt(skyMoment(), place) : null;
}

/** The sun of a night map: the deepest of the sky stops, which no time of day changes. */
const NIGHT_SUN: SunPosition = { azimuth: 180, altitude: -18 };

/** Whether the map is a night one because the app is dark: not on e-ink, which has no palette to go dark with. */
export function darkMapOn() {
    return get(mapFollowsDarkMode) && isDarkTheme(get(currentRealTheme)) && !isEInk;
}

/** What the map's light, sky, fog and hillshade are drawn for: the celestial sun of the time in 3D, else the night of a dark app, else nothing (the settings). */
export function mapSun(): SunPosition | null {
    return celestialSun() ?? (darkMapOn() ? NIGHT_SUN : null);
}

/** The SDK's own light, which a map that was lit for the night is given back. */
export const SDK_LIGHT = { sunIntensity: 1, sunColor: argb('#FFFFFF'), ambientIntensity: 1, ambientColor: argb('#FFFFFF') };

/** The small maps of the pages (route hero, item, train): lit by the app's theme as the main map is, not by its settings. */
const nightMaps = new Set<MassifMap>();

function applyNightLight(map: MassifMap) {
    const look = darkMapOn() ? skyAt(NIGHT_SUN.altitude) : null;
    map.light({ type: 'light' }).apply(
        look
            ? {
                  sunOverridingStyle: true,
                  dayCycleLightsEnabled: true,
                  dayCycleLightStops: PANORAMA_LIGHT_STOPS,
                  sunAzimuth: NIGHT_SUN.azimuth,
                  sunAltitude: NIGHT_SUN.altitude,
                  sunIntensity: look.sunIntensity,
                  sunColor: look.sunColor
              }
            : { sunOverridingStyle: false, dayCycleLightsEnabled: false, ...SDK_LIGHT }
    );
}

/** Night or day on `map` now, and as the app's theme changes. Returns what stops it: call it before the map is destroyed. */
export function followNightLight(map: MassifMap) {
    nightMaps.add(map);
    applyNightLight(map);
    return () => {
        nightMaps.delete(map);
    };
}

for (const store of [mapFollowsDarkMode, currentRealTheme]) {
    store.subscribe(() => {
        nightMaps.forEach((map) => {
            try {
                applyNightLight(map);
            } catch (error) {
                // a map that went with its page
                nightMaps.delete(map);
            }
        });
    });
}

function updateSunTimes() {
    const place = lookedAt();
    if (!celestialOn() || !place) {
        return;
    }
    const { sunrise, sunset } = sunEvents(skyMoment(), place);
    terrainSunTimes.set({ rise: sunrise, set: sunset });
}

const starsEnabled = derived([terrain3dActive, terrainCelestial, terrainStars, peakFinderActive], ([active, celestial, stars, panorama]) => active && celestial && stars && !panorama && !isEInk);

let starsMap: MassifMap = null;

function setupStars() {
    if (!starsMap) {
        return;
    }
    const map = starsMap;
    const context: PeakFinderSkyContext = {
        map,
        eye: lookedAt,
        dark: () => (celestialSun()?.altitude ?? 90) < DARK_BELOW,
        degreesPerDp: () => FIELD_OF_VIEW_Y / Math.max(1, screenHeightDips)
    };
    setupPeakFinderStars(context, starsEnabled);
}

/**
 * `refresh` redraws the sky and the fog for the sun: called as the moment or the look changes, and on a minute's clock while
 * the moment is now. Once, when the module loads. (The light follows the same stores from `terrain3d`, with the others it has.)
 */
export function watchCelestial(refresh: () => void) {
    let first = true;
    const run = () => {
        if (!first) {
            updateSunTimes();
            refresh();
        }
    };
    skyTime.subscribe(run);
    terrainCelestial.subscribe(run);
    // a dark app turns the map night, and a light one day again
    mapFollowsDarkMode.subscribe(run);
    currentRealTheme.subscribe(run);
    // the panorama borrowed the star layer: it is ours again when that closes
    peakFinderActive.subscribe((active) => !first && !active && setupStars());
    setInterval(() => get(skyTime) === null && celestialOn() && run(), CLOCK_MS);
    // the sun is over the point looked at: re-read once a move settles
    onStable = () => celestialOn() && run();
    first = false;
}

let onStable: () => unknown = null;

export function onCelestialMapStable() {
    onStable?.();
}

export function onCelestialMapReady(map: MassifMap) {
    starsMap = map;
    setupStars();
}

export function onCelestialMapDestroyed() {
    starsMap = null;
    teardownPeakFinderStars();
}
