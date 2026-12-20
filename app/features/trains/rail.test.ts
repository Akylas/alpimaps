import { afterEach, describe, expect, it, vi } from 'vitest';

const { closeBottomSheet, navigate, showTransitSheet } = vi.hoisted(() => ({ closeBottomSheet: vi.fn(), navigate: vi.fn(), showTransitSheet: vi.fn() }));

vi.mock('@nativescript-community/ui-bottomsheet/svelte', () => ({ closeBottomSheet }));
vi.mock('@shared/utils/showError', () => ({ showError: vi.fn() }));
vi.mock('@shared/utils/svelte/ui', () => ({ navigate }));
vi.mock('~/features/trains/showTransitSheet', () => ({ showTransitSheet }));
vi.mock('~/features/trains/TrainPage.svelte', () => ({ default: 'TrainPage' }));
vi.mock('~/helpers/locale', () => ({ lc: (key: string) => key }));
vi.mock('~/mapModules/ItemFormatter', () => ({ formatter: { getItemName: () => 'Grenoble' } }));
vi.mock('~/mapModules/MapModule', () => ({ getMapContext: () => ({ getMainPage: () => 'main-page' }) }));

import { showRailTrip } from '~/features/trains/rail';
import type { TransitousStopTime } from '~/features/trains/TransitousService';
import { featureItemActions, featureLeadingActions } from '~/mapModules/mapFeatures';
import type { IItem } from '~/models/Item';

const STOP_TIME = { tripId: 'trip-17630', place: { name: 'Grenoble', stopId: 'a' } } as TransitousStopTime;

afterEach(() => {
    vi.clearAllMocks();
});

describe('a train picked on the station board', () => {
    const board = { arrivals: true, position: { lat: 45.19, lon: 5.71 }, stationName: 'Grenoble' };

    it('opens as a page of its own, knowing the board row it was picked from and its tab, and the sheet closes for it', async () => {
        await showRailTrip(STOP_TIME, board);
        expect(closeBottomSheet).toHaveBeenCalled();
        expect(navigate).toHaveBeenCalledWith({ page: 'TrainPage', props: expect.objectContaining({ tripId: 'trip-17630', stopTime: STOP_TIME, arrivals: true }) });
    });

    it('brings the board back, on the same tab, when the page is left', async () => {
        await showRailTrip(STOP_TIME, board);
        navigate.mock.calls[0][0].props.onLeave();
        expect(showTransitSheet).toHaveBeenCalledWith({ id: 'station', name: 'Grenoble', position: board.position, arrivals: true }, 'main-page');
    });
});

describe('a railway station', () => {
    const station = { geometry: { type: 'Point', coordinates: [5.71, 45.19] }, properties: { class: 'railway', subclass: 'station' } } as unknown as IItem;

    it('offers its board before saving it', () => {
        expect(featureLeadingActions(station)).toContain('rail');
        expect(featureItemActions(station).map((action) => action.id)).toContain('rail');
    });

    it('opens its board in the transit sheet over the map', async () => {
        await featureItemActions(station)
            .find((action) => action.id === 'rail')
            .onTap();
        expect(showTransitSheet).toHaveBeenCalledWith({ id: 'station', name: 'Grenoble', position: { lat: 45.19, lon: 5.71 } }, 'main-page');
    });
});
