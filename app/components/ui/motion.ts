import { Utils, type View } from '@nativescript/core';

/** The system asks for no motion: states are shown at once, nothing pulses. */
export function reducedMotion(): boolean {
    if (__IOS__) {
        return UIAccessibilityIsReduceMotionEnabled();
    }
    const resolver = Utils.android.getApplicationContext().getContentResolver();
    return android.provider.Settings.Global.getFloat(resolver, 'animator_duration_scale', 1) === 0;
}

const generations = new WeakMap<View, number>();

/** Shows or hides a view with a short fade and slide: hidden means collapsed, so the layout closes up. */
export async function setShown(view: View, shown: boolean, { animated = true, distance = 12, duration = 200 } = {}) {
    const generation = (generations.get(view) ?? 0) + 1;
    generations.set(view, generation);
    const instant = !animated || reducedMotion();
    if (shown) {
        view.visibility = 'visible';
        if (instant) {
            view.opacity = 1;
            view.translateY = 0;
            return;
        }
        view.opacity = 0;
        view.translateY = distance;
        await view.animate({ opacity: 1, translate: { x: 0, y: 0 }, duration, curve: 'easeOut' });
    } else {
        if (!instant) {
            await view.animate({ opacity: 0, translate: { x: 0, y: distance }, duration, curve: 'easeIn' });
        }
        // a newer call took over while this one animated
        if (generations.get(view) === generation) {
            view.visibility = 'collapse';
            view.opacity = 1;
            view.translateY = 0;
        }
    }
}
