import { Utils, type View } from '@nativescript/core';
import { isEInk } from '~/helpers/theme';
import { collapseFrame } from './collapse';

/** The system asks for no motion, or the screen is e-ink (no motion there, ever): states are shown at once, nothing pulses. */
export function reducedMotion(): boolean {
    if (isEInk) {
        return true;
    }
    if (__IOS__) {
        return UIAccessibilityIsReduceMotionEnabled();
    }
    // the animator scale is 0 when the system animations are off
    return !android.animation.ValueAnimator.areAnimatorsEnabled();
}

const generations = new WeakMap<View, number>();

const heightGenerations = new WeakMap<View, number>();

/** The height a view takes at the width of its parent, laid out freely: what a body will grow to. */
export function naturalHeight(view: View): number {
    const parent = view.parent as View;
    view.measure(Utils.layout.makeMeasureSpec(parent.getMeasuredWidth(), Utils.layout.EXACTLY), Utils.layout.makeMeasureSpec(0, Utils.layout.UNSPECIFIED));
    return Utils.layout.toDeviceIndependentPixels(view.getMeasuredHeight());
}

/**
 * Opens a view from nothing to `height`, or closes it to nothing, fading it, one frame at a time: the rows under it move with it
 * (the native height animation only moves the bounds on iOS, the layout following at the end). An open view is left `auto`.
 */
export function animateHeight(view: View, { height, opening, duration = 220 }: { height: number; opening: boolean; duration?: number }): Promise<void> {
    const generation = (heightGenerations.get(view) ?? 0) + 1;
    heightGenerations.set(view, generation);
    const apply = (progress: number) => {
        const frame = collapseFrame(progress, height, opening);
        view.height = frame.height;
        view.opacity = frame.opacity;
    };
    const finish = () => {
        if (opening) {
            view.height = 'auto';
            view.opacity = 1;
        } else {
            apply(1);
        }
    };
    if (reducedMotion()) {
        finish();
        return Promise.resolve();
    }
    apply(0);
    return new Promise((resolve) => {
        const start = Date.now();
        const step = () => {
            // a newer call took the view over
            if (heightGenerations.get(view) !== generation) {
                resolve();
                return;
            }
            const progress = (Date.now() - start) / duration;
            if (progress >= 1) {
                finish();
                resolve();
                return;
            }
            apply(progress);
            requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    });
}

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
