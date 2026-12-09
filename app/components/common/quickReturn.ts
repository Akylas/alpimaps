import type { CollectionView } from '@nativescript-community/ui-collectionview';
import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
import type { EventData, View } from '@nativescript/core';

interface ScrollEvent extends EventData {
    scrollOffset: number;
    scrollSize: number;
    dy: number;
}

const SLIDE_DURATION = 150;

/** Where the bar goes for a scroll of `delta` (positive: down the list): `-height` (gone) down, 0 (shown) up and at the top, else where it is. */
export function barTarget(current: number, delta: number, atTop: boolean, height: number) {
    if (atTop || delta < 0) {
        return 0;
    }
    return delta > 0 ? -height : current;
}

/** The offset of a list, the bounce past the top and past the end left out. */
export function scrollPosition(offset: number, scrollSize: number) {
    return Math.min(Math.max(offset, 0), Math.max(scrollSize, 0));
}

/**
 * Action for a list, like Material's HideViewOnScrollBehavior: the bar is over the list, which keeps room for it at its top.
 * It slides away when the list scrolls down and back when it scrolls up or is at the top.
 */
export function quickReturn(node: NativeViewElementNode<CollectionView>, { bar, height }: { bar: () => View | undefined; height: number }) {
    let target = 0;
    let lastPosition: number;

    function slideTo(view: View, translation: number) {
        view.cancelAllAnimations();
        view.visibility = 'visible';
        view.animate({ translate: { x: 0, y: translation }, duration: SLIDE_DURATION })
            .then(() => {
                // the part of the bar that would show over the grabber
                if (target === translation && translation <= -height) {
                    view.visibility = 'hidden';
                }
            })
            // cancelled by the next slide
            .catch(() => undefined);
    }

    function onScroll(event: ScrollEvent) {
        const view = bar();
        if (!view) {
            return;
        }
        let delta: number;
        if (__ANDROID__) {
            // the offset of a RecyclerView is an estimate that jumps with rows of different heights, the pixels it scrolled are exact
            delta = event.dy;
        } else {
            const position = scrollPosition(event.scrollOffset, event.scrollSize);
            delta = lastPosition === undefined ? 0 : position - lastPosition;
            lastPosition = position;
        }
        const next = barTarget(target, delta, event.scrollOffset <= 0, height);
        if (next !== target) {
            target = next;
            slideTo(view, next);
        }
    }

    node.addEventListener('scroll', onScroll);
    return {
        destroy() {
            node.removeEventListener('scroll', onScroll);
        }
    };
}
