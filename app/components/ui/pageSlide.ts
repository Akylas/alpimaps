// The motion of the pages of a sheet (COMPONENTS.md, "Sheet with pages"): the page that opens comes in from the right while the one
// below leaves to the left and fades. Logic only, `PageStack.svelte` applies it (another base name: `./PageStack` would resolve to the component).

export interface PageSpec {
    id: string;
    [prop: string]: unknown;
}

export interface PageSlide {
    translateX: number;
    opacity: number;
}

/** The page opening, `progress` 0 (off screen to the right) to 1 (in place). */
export function incomingSlide(progress: number, width: number): PageSlide {
    return { translateX: (1 - progress) * width, opacity: 0.4 + 0.6 * progress };
}

/** The page under it, the same progress: 0 in place, 1 gone to the left. */
export function outgoingSlide(progress: number, width: number): PageSlide {
    return { translateX: 0 - progress * width, opacity: 1 - progress };
}

/** How far the top page is open while a finger drags it to the right by `offset` (an edge swipe back). */
export function slideProgress(offset: number, width: number): number {
    return 1 - Math.min(Math.max(offset / width, 0), 1);
}

const FLICK_VELOCITY = 500;

/** A swipe back is let go: a flick decides, either way, else the page goes back when it was dragged past half the width. */
export function shouldGoBack(offset: number, velocity: number, width: number): boolean {
    if (Math.abs(velocity) > FLICK_VELOCITY) {
        return velocity > 0 && offset > 0;
    }
    return offset > width / 2;
}
