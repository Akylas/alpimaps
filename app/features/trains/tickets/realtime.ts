import { addSncfRealtime } from '~/features/trains/SncfRealtimeService';
import type { RealtimeSource } from '~/features/trains/tickets/operators';
import type { TransitousStopTime } from '~/features/trains/TransitousService';

type Overlay = (stopTimes: TransitousStopTime[], arrivals: boolean) => Promise<TransitousStopTime[]>;

/**
 * What puts the delays of an operator on top of the schedule Transitous gives. A new operator with a feed of its own is an entry
 * here, a `RealtimeSource` in `operators.ts`, and the operator that names it.
 */
const OVERLAYS: Record<RealtimeSource, Overlay> = {
    'sncf-gtfs-rt': addSncfRealtime,
    // Transitous reads the real-time feeds of the others itself
    transitous: async (stopTimes) => stopTimes
};

/** a follow made before operators were told has no source: it is the SNCF one, the only patch there ever was */
export function realtimeOverlay(source: RealtimeSource | undefined): Overlay {
    return OVERLAYS[source ?? 'sncf-gtfs-rt'];
}
