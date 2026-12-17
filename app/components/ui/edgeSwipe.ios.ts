import type { View } from '@nativescript/core';
import type { EdgeSwipeCallbacks } from './edgeSwipe';

// where a swipe may start, from the left of the view: the iOS 26 sheet floats a few points off the screen edge, so the screen edge
// recogniser never sees a touch that starts inside it
const EDGE_WIDTH = 44;

@NativeClass
class EdgeSwipeHandler extends NSObject implements UIGestureRecognizerDelegate {
    public static ObjCProtocols = [UIGestureRecognizerDelegate];
    public static ObjCExposedMethods = {
        swipe: { returns: interop.types.void, params: [interop.types.id] }
    };

    private _callbacks: EdgeSwipeCallbacks;
    private _view: WeakRef<UIView>;
    private _tracking = false;

    public static initWithCallbacks(callbacks: EdgeSwipeCallbacks, view: UIView): EdgeSwipeHandler {
        const handler = EdgeSwipeHandler.new() as EdgeSwipeHandler;
        handler._callbacks = callbacks;
        handler._view = new WeakRef(view);
        return handler;
    }

    // a horizontal drag that starts at the left edge of the view
    public gestureRecognizerShouldBegin(recognizer: UIGestureRecognizer): boolean {
        const view = this._view.get();
        if (!view || !(recognizer instanceof UIPanGestureRecognizer)) {
            return false;
        }
        const velocity = recognizer.velocityInView(view);
        return recognizer.locationInView(view).x < EDGE_WIDTH && velocity.x > Math.abs(velocity.y);
    }

    // the sliders and lists keep their own drags
    public gestureRecognizerShouldRecognizeSimultaneouslyWithGestureRecognizer(): boolean {
        return true;
    }

    public swipe(recognizer: UIPanGestureRecognizer): void {
        const view = this._view.get();
        if (!view) {
            return;
        }
        const offset = recognizer.translationInView(view).x;
        switch (recognizer.state) {
            case UIGestureRecognizerState.Began:
                this._tracking = this._callbacks.onBegin();
                break;
            case UIGestureRecognizerState.Changed:
                if (this._tracking) {
                    this._callbacks.onMove(offset);
                }
                break;
            case UIGestureRecognizerState.Ended:
                if (this._tracking) {
                    this._callbacks.onEnd(offset, recognizer.velocityInView(view).x);
                }
                this._tracking = false;
                break;
            case UIGestureRecognizerState.Cancelled:
            case UIGestureRecognizerState.Failed:
                if (this._tracking) {
                    this._callbacks.onEnd(0, 0);
                }
                this._tracking = false;
                break;
        }
    }
}

// the recogniser holds its target and delegate weakly: they live here while it is attached
const attached = new Set<EdgeSwipeHandler>();

export function attachEdgeSwipe(view: View, callbacks: EdgeSwipeCallbacks): () => void {
    const native = view.nativeViewProtected as UIView;
    const handler = EdgeSwipeHandler.initWithCallbacks(callbacks, native);
    const recognizer = UIPanGestureRecognizer.alloc().initWithTargetAction(handler, 'swipe');
    recognizer.delegate = handler;
    native.addGestureRecognizer(recognizer);
    attached.add(handler);
    return () => {
        native.removeGestureRecognizer(recognizer);
        recognizer.delegate = null;
        attached.delete(handler);
    };
}
