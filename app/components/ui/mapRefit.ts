/**
 * The map SDK takes a view's new size on its GL thread, a frame or more after the layout: a fit made on `layoutChanged` is computed
 * on the old size. `onLayout` (layoutChanged, mapReady) starts the wait; the idle of a frame already in flight at the layout is let go,
 * the next one was drawn at the new size and fits.
 */
export function refitOnceDrawn(fit: () => void) {
    let framesToWait = 0;
    return {
        onLayout() {
            framesToWait = 2;
        },
        onIdle() {
            if (framesToWait > 0 && --framesToWait === 0) {
                fit();
            }
        }
    };
}
