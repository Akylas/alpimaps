// The points of the route being planned as the panel keeps them: GeoJSON features with the flags of their place in the route. What builds them
// and what is derived from them, no state: the panel owns the list.
import type { Feature, Point } from 'geojson';
import { formatDistance } from '~/helpers/formatter';
import { getDistance } from '~/helpers/geolib';
import type { DirectionsPlace } from '~/mapModules/mapFeatures';
import type { MapPos } from '~/utils/geo';

/** A point the user added: `metaData` is what the place it comes from tells (its title, its flags). */
export function createWayPoint(position: MapPos, metaData): Feature {
    const toAdd: Feature = {
        type: 'Feature',
        properties: {
            id: Date.now() + '',
            showOnMap: false,
            ...metaData
        },
        geometry: {
            type: 'Point',
            coordinates: [position.lon, position.lat]
        }
    };
    toAdd.properties.name = metaData.title || metaData.name;
    return toAdd;
}

/** The points of a route restored from the places it goes through, the first is the start and the last the end. */
export function wayPointsFromPlaces(places: DirectionsPlace[]): Feature[] {
    const id = Date.now();
    return places.map(({ name, position }, index) => ({
        type: 'Feature',
        properties: { id: id + index + '', showOnMap: false, isStart: index === 0, isStop: index === places.length - 1, name },
        geometry: { type: 'Point', coordinates: [position.lon, position.lat] }
    }));
}

/** The straight line between each point and the next one, with its length: what is drawn before the route is computed. */
export function wayPointLines(waypoints: { geometry: Point }[]): Feature[] {
    const lines: Feature[] = [];
    let lastWp: { geometry: Point };
    waypoints.forEach((w, i) => {
        if (lastWp) {
            const id = Date.now() + '' + i;
            lines.push({
                type: 'Feature',
                properties: {
                    id,
                    class: 'waypointline',
                    text: formatDistance(getDistance(lastWp.geometry.coordinates, w.geometry.coordinates))
                },
                geometry: {
                    type: 'LineString',
                    coordinates: [lastWp.geometry.coordinates, w.geometry.coordinates]
                }
            });
        }
        lastWp = w;
    });
    return lines;
}

export function wayPointPositions(waypoints: { geometry: Point }[]): MapPos[] {
    return waypoints.map((waypoint) => ({ lat: waypoint.geometry.coordinates[1], lon: waypoint.geometry.coordinates[0] }));
}

/** The points are edited in place, a copy keeps what was recorded of them from changing. */
export function copyWayPoints<T extends { properties: object }>(source: T[]): T[] {
    return source.map((waypoint) => ({ ...waypoint, properties: { ...waypoint.properties } }));
}

/** What is kept of the routes shown once one more is: what was undone is dropped, the oldest go past `max`. */
export function appendHistory<T>(history: T[], index: number, snapshot: T, max: number): T[] {
    return [...history.slice(0, index + 1), snapshot].slice(-max);
}
