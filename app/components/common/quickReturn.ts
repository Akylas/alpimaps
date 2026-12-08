export interface QuickReturn {
    /** A scroll of `delta` (positive: further down the list); returns the translation of the bar, from `-height` (gone) to 0 (shown). */
    update(delta: number, atTop: boolean): number;
    /** The rest position nearest to the bar, which the bar then holds. */
    settle(): number;
    /** The bar is where an animation left it. */
    hold(translation: number): void;
    /** The list is back at the top. */
    reset(): void;
}

/**
 * The bar of a quick return header: it follows the scroll one for one, so it leaves the list's layout alone, and is shown
 * whenever the list is at the top. The scroll is the sum of the deltas, not an offset the list estimates.
 */
export function quickReturn(height: number): QuickReturn {
    let translation = 0;
    // how far the list went from the top
    let position = 0;
    return {
        update(delta, atTop) {
            if (atTop) {
                position = 0;
                translation = 0;
                return 0;
            }
            position = Math.max(position + delta, 0);
            // never further than the list scrolled: the room of the bar is under it until then
            translation = Math.max(-position, -height, Math.min(translation - delta, 0));
            return translation;
        },
        settle() {
            translation = translation < -height / 2 && position >= height ? -height : 0;
            return translation;
        },
        hold(held) {
            translation = held;
        },
        reset() {
            translation = 0;
            position = 0;
        }
    };
}

/** The move between two offsets of a list that tells its offset, the bounce past the top and past the end left out. */
export function scrollStep(last: number | undefined, offset: number, maxOffset: number) {
    const position = Math.min(Math.max(offset, 0), Math.max(maxOffset, 0));
    return { delta: last === undefined ? 0 : position - last, position };
}
