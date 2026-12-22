import { describe, expect, it, vi } from 'vitest';

import { subscribeToMapEvents } from './mapEvents';

function setup() {
    const handlers: Record<string, (event?: any) => void> = {};
    const map = {
        camera: () => ({ rotation: () => 12.3456 }),
        subscribe: (name: string, handler: (event?: any) => void) => (handlers[name] = handler),
        onInteraction: (handler) => (handlers.interaction = handler),
        onStable: (handler) => (handlers.stable = handler),
        onIdle: (handler) => (handlers.idle = handler),
        onClick: (handler) => (handlers.click = handler)
    };
    const deps = {
        mapContext: { runOnModules: vi.fn() } as any,
        unFocusSearch: vi.fn(),
        endPendingFit: vi.fn(),
        saveCameraState: vi.fn(),
        onMapClicked: vi.fn(),
        onRotationChanged: vi.fn()
    };
    subscribeToMapEvents(map as any, deps);
    return { deps, handlers };
}

describe('subscribeToMapEvents', () => {
    it('tells the modules the map moved and the rotation it has, rounded', () => {
        const { deps, handlers } = setup();
        handlers['map.moved']({ reason: 'gesture' });
        expect(deps.mapContext.runOnModules).toHaveBeenCalledWith('onMapMove', { data: { reason: 'gesture' } });
        expect(deps.onRotationChanged).toHaveBeenCalledWith(12.35);
    });

    it('saves the camera once per movement, when the map is stable', () => {
        const { deps, handlers } = setup();
        handlers.stable({ reason: 'idle' });
        expect(deps.saveCameraState).not.toHaveBeenCalled();
        handlers['map.moved']({});
        handlers.stable({ reason: 'idle' });
        handlers.stable({ reason: 'idle' });
        expect(deps.saveCameraState).toHaveBeenCalledTimes(1);
        expect(deps.mapContext.runOnModules).toHaveBeenCalledWith('onMapStable', { data: { reason: 'idle' } });
    });

    it('unfocuses the search on the first touch of a movement only, and ends a pending fit every time', () => {
        const { deps, handlers } = setup();
        handlers.interaction({ panAction: true });
        expect(deps.unFocusSearch).toHaveBeenCalledTimes(1);
        handlers.interaction({ panAction: true });
        expect(deps.unFocusSearch).toHaveBeenCalledTimes(1);
        expect(deps.endPendingFit).toHaveBeenCalledTimes(2);
        expect(deps.mapContext.runOnModules).toHaveBeenCalledWith('onMapInteraction', { data: expect.objectContaining({ panAction: true }) });
    });

    it('turns a click into a position the app knows', () => {
        const { deps, handlers } = setup();
        handlers.click({ clickType: 'CLICK_TYPE_LONG', getPos: () => [5.2, 45.1] });
        expect(deps.onMapClicked).toHaveBeenCalledWith({ data: { clickType: 'CLICK_TYPE_LONG', position: { lat: 45.1, lon: 5.2 } } });
    });
});
