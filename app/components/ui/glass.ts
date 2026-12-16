import type { Color } from '@nativescript/core';

/** The system glass of an iOS 26 view, touched like the system's buttons: it lifts and follows the finger. `tint` colours it. */
export function interactiveGlass(tint?: string | Color) {
    // the view takes a colour as a string or a native colour, not a Color
    return { variant: 'regular', interactive: true, ...(tint ? { tint: typeof tint === 'string' ? tint : tint.hex } : {}) } as const;
}

// the glass view of the system only follows the width of its view: when the content grows, it is told
export function fitGlass(view: object) {
    const nativeView = __IOS__ ? Reflect.get(view, 'nativeView') : null;
    const effectView = nativeView ? Reflect.get(nativeView, '_glassEffectView') : null;
    if (effectView) {
        effectView.frame = nativeView.ios.bounds;
    }
}
