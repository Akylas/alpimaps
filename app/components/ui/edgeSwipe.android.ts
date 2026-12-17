import type { View } from '@nativescript/core';
import type { EdgeSwipeCallbacks } from './edgeSwipe';

// the system back (the gesture or the button) is handled by the sheet's `onBack`
export function attachEdgeSwipe(_view: View, _callbacks: EdgeSwipeCallbacks): () => void {
    return () => {};
}
