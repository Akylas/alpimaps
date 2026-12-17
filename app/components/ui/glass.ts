import type { Color } from '@nativescript/core';

/** The system glass of an iOS 26 view, touched like the system's buttons: it lifts and follows the finger. `tint` colours it. */
export function interactiveGlass(tint?: string | Color) {
    // the view takes a colour as a string or a native colour, not a Color
    return { variant: 'regular', interactive: true, ...(tint ? { tint: typeof tint === 'string' ? tint : tint.hex } : {}) } as const;
}

// the glass view of the system only follows the width of its view: when the content grows, it is told.
// `view` is the NativeScript view: it is the one that owns the effect view, not its native view
export function fitGlass(view: object, interactive = false) {
    const effectView = __IOS__ ? Reflect.get(view, '_glassEffectView') : null;
    const nativeView = effectView ? Reflect.get(view, 'nativeViewProtected') : null;
    if (nativeView) {
        effectView.frame = nativeView.bounds;
        // the system lifts an interactive glass under the finger only when its effect view is the one touched
        effectView.userInteractionEnabled = interactive;
    }
}
