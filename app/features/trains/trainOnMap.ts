import { estimatePosition, stopsOfLeg } from '~/features/trains/livePosition';
import { clearLineOnMap, setTrainOnMap, showLineOnMap } from '~/features/trains/lineOnMap';
import type { TransitousLeg } from '~/features/trains/TransitousService';
import { decompress } from '~/services/NetworkService';

let current: { tripId: string; coordinates: number[][]; stops: ReturnType<typeof stopsOfLeg> };

/** Draws a train's path and its stops on the main map, fits them above the sheet, and marks where the train is. */
export function showTrainOnMap(leg: TransitousLeg, { fit = true }: { fit?: boolean } = {}) {
    if (!leg.legGeometry) {
        return undefined;
    }
    const coordinates = decompress(leg.legGeometry.points, leg.legGeometry.precision ?? 6).map(({ lat, lon }) => [lon, lat]);
    const stops = stopsOfLeg(leg);
    current = { tripId: leg.tripId, coordinates, stops };
    showLineOnMap({
        id: leg.tripId,
        color: leg.routeColor ? `#${leg.routeColor}` : undefined,
        coordinates,
        stops: stops.map((stop, index) => ({ id: `${leg.tripId}:${index}`, name: stop.name, lat: stop.lat, lon: stop.lon })),
        fit
    });
    return updateTrainOnMap();
}

/** Moves the mark to where the train is by now (it only is an estimate: no feed gives a position). `undefined` when nothing is drawn. */
export function updateTrainOnMap(now = Date.now()) {
    if (!current) {
        return undefined;
    }
    const position = estimatePosition(current.stops, current.coordinates, now);
    setTrainOnMap(position ?? null);
    return position;
}

export function clearTrainOnMap() {
    current = undefined;
    clearLineOnMap();
}
