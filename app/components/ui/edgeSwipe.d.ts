import type { View } from '@nativescript/core';

export interface EdgeSwipeCallbacks {
    /** the finger starts at the left edge: false when there is nothing to swipe back to */
    onBegin: () => boolean;
    /** the finger moved right by `offset` */
    onMove: (offset: number) => void;
    /** the finger is up (or the swipe was cancelled: offset 0) */
    onEnd: (offset: number, velocity: number) => void;
}

/** iOS: the swipe from the left edge of the sheet that goes back a page. Elsewhere the system back does it and this does nothing. Returns what removes it. */
export function attachEdgeSwipe(view: View, callbacks: EdgeSwipeCallbacks): () => void;
