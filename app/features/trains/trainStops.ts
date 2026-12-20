import type { MapPos } from '~/utils/geo';

import type { TimedStop, TrainPosition } from '~/features/trains/livePosition';

export interface StopRow extends TimedStop {
    index: number;
    /** `here`: the train is stopped at it */
    state: 'passed' | 'here' | 'upcoming';
    /** where you get on */
    boarding: boolean;
    /** where you get off */
    destination: boolean;
    track?: string;
}

/** The stops of a train as the page lists them, dimmed once passed, and the stop the train is after while it is between two. */
export function stopRowsOf(
    stops: TimedStop[],
    position: TrainPosition | undefined,
    { boardingIndex, destinationIndex, tracks = {} }: { boardingIndex: number; destinationIndex: number; tracks?: Record<number, string> }
): { rows: StopRow[]; movingAfter?: number } {
    const rows = stops.map((stop, index): StopRow => {
        let state: StopRow['state'] = 'upcoming';
        if (position && position.phase !== 'beforeDeparture') {
            if (position.phase === 'arrived' || index < position.stopIndex || (index === position.stopIndex && position.phase === 'moving')) {
                state = 'passed';
            } else if (index === position.stopIndex) {
                state = 'here';
            }
        }
        return { ...stop, index, state, boarding: index === boardingIndex, destination: index === destinationIndex, track: tracks[index] };
    });
    return { rows, movingAfter: position?.phase === 'moving' ? position.stopIndex : undefined };
}

export interface MapStop extends MapPos {
    id: string;
    name: string;
}

/** One train drawn on the map of its page. */
export interface MapLeg {
    id: string;
    /** `#rrggbb` */
    color: string;
    coordinates: number[][];
    stops: MapStop[];
}
