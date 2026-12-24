// A section body opening or closing: how high it is, and how visible, at a point of the time. Logic only, `motion.ts` applies it frame by frame.

/** `progress` 0 to 1 through the time. Opening decelerates into place, closing accelerates away. */
export function collapseFrame(progress: number, height: number, opening: boolean): { height: number; opacity: number } {
    const time = Math.min(Math.max(progress, 0), 1);
    const open = opening ? 1 - (1 - time) ** 3 : 1 - time ** 3;
    return { height: open * height, opacity: open };
}
