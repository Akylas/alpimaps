import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { clearItineraryLayer, followSupport, getTrip, mapContext, showItineraryOnMap, showTransitSheet } = vi.hoisted(() => ({
    followSupport: { supported: false },
    clearItineraryLayer: vi.fn(),
    getTrip: vi.fn(),
    mapContext: { selectItem: vi.fn(), unselectItem: vi.fn(), zoomToItem: vi.fn(), getMainPage: vi.fn(() => 'main-page') },
    showItineraryOnMap: vi.fn(),
    showTransitSheet: vi.fn()
}));

vi.mock('@nativescript-community/ui-bottomsheet/svelte', () => ({ closeBottomSheet: vi.fn() }));
vi.mock('@shared/utils/showError', () => ({ showError: vi.fn() }));
vi.mock('~/features/trains/TransitousService', () => ({ transitousService: { getTrip } }));
vi.mock('~/features/trains/itinerary', () => ({ clearItineraryLayer, showItineraryOnMap }));
vi.mock('~/features/trains/showTransitSheet', () => ({ showTransitSheet }));
vi.mock('~/features/trains/trainFollowSupported', () => ({
    get trainFollowSupported() {
        return followSupport.supported;
    }
}));
vi.mock('~/helpers/locale', () => ({ lc: (key: string) => key }));
vi.mock('~/mapModules/ItemFormatter', () => ({ formatter: {} }));
vi.mock('~/mapModules/MapModule', () => ({ getMapContext: () => mapContext }));
vi.mock('~/mapModules/registry', () => ({ registerMapModule: vi.fn() }));
vi.mock('~/services/NetworkService', () => ({
    decompress: () => [
        { lat: 45.19, lon: 5.71 },
        { lat: 45.76, lon: 4.86 }
    ]
}));
vi.mock('~/utils/ui/index.common', () => ({ showSnack: vi.fn() }));

import { showRailTrip } from '~/features/trains/rail';
import type { TransitousStopTime } from '~/features/trains/TransitousService';
import { featureClaimsItem, featureItemActions, featureKeptBuiltInActions, featureLeadingActions } from '~/mapModules/mapFeatures';
import type { IItem } from '~/models/Item';

const STATION = { stationName: 'Grenoble', position: { lat: 45.19, lon: 5.71 }, arrivals: true };
const STOP_TIME = { tripId: 'trip-17630', place: { name: 'Grenoble', stopId: 'a' } } as TransitousStopTime;

async function pickTrain() {
    getTrip.mockResolvedValue({ displayName: 'TER 17630', tripId: 'trip-17630', tripTo: { name: 'Lyon Part Dieu' }, legGeometry: { points: 'x', length: 2 } });
    await showRailTrip(STOP_TIME, STATION);
    const { item } = mapContext.selectItem.mock.calls[0][0] as { item: IItem };
    return item;
}

describe('a train picked on the station board', () => {
    beforeEach(() => {
        followSupport.supported = false;
    });
    afterEach(() => {
        vi.clearAllMocks();
    });

    it('is drawn on the map and fitted above the sheet that shows it', async () => {
        const item = await pickTrain();
        expect(showItineraryOnMap).toHaveBeenCalledWith(
            expect.objectContaining({ legs: [expect.objectContaining({ tripId: 'trip-17630' })] }),
            expect.objectContaining({ fit: false, owner: 'railTrip' })
        );
        expect(mapContext.zoomToItem).toHaveBeenCalledWith({ item, followInsets: true });
    });

    it('is claimed by the feature on every platform, with the actions it keeps', async () => {
        const item = await pickTrain();
        expect(featureClaimsItem(item)).toBe(true);
        expect(featureKeptBuiltInActions(item)).toEqual(['share']);
    });

    it('offers only the way back where it cannot be followed', async () => {
        const item = await pickTrain();
        expect(featureItemActions(item).map((action) => action.id)).toEqual(['rail_trip_back']);
        expect(featureLeadingActions(item)).toEqual(['rail_trip_back']);
    });

    it('offers following too where the platform can', async () => {
        followSupport.supported = true;
        const item = await pickTrain();
        expect(featureItemActions(item).map((action) => action.id)).toEqual(['rail_trip_back', 'rail_trip_follow']);
    });

    it('goes back to the board it was picked from, on the same tab', async () => {
        const item = await pickTrain();
        const back = featureItemActions(item).find((action) => action.id === 'rail_trip_back');
        await back.onTap();
        expect(mapContext.unselectItem).toHaveBeenCalled();
        expect(showTransitSheet).toHaveBeenCalledWith({ id: 'station', name: 'Grenoble', position: STATION.position, arrivals: true }, 'main-page');
    });
});
