/** The route header fades out, and the content below it takes its room, between `start` and `end`: sheet positions in dp, `end` being in the lowered steps */
export interface HeaderCollapse {
    height: number;
    start: number;
    end: number;
}

// a card that is hardly taller than the header leaves the map no room worth the shift
const MIN_GAIN = 48;

/** Lowers the steps from the card's step up by the header, which has left by then. `cardStep` is -1 when there is no card. */
export function planCollapse(steps: number[], cardStep: number, headerHeight: number): { steps: number[]; collapse: HeaderCollapse | null } {
    // the header and the actions come first: the card is a step on its own after them
    if (cardStep < 3) {
        return { steps, collapse: null };
    }
    const start = steps[cardStep - 1];
    const end = steps[cardStep] - headerHeight;
    if (end - start < MIN_GAIN) {
        return { steps, collapse: null };
    }
    return { steps: steps.map((step, index) => (index >= cardStep ? step - headerHeight : step)), collapse: { height: headerHeight, start, end } };
}

/** The header's opacity at `position`, and how far the content below it has moved up. `discrete` (e-ink) only switches on arrival. */
export function collapseAt(position: number, collapse: HeaderCollapse | null, discrete = false) {
    if (!collapse) {
        return { shift: 0, opacity: 1 };
    }
    const { end, height, start } = collapse;
    const ratio = Math.min(Math.max((position - start) / (end - start), 0), 1);
    const progress = discrete ? Math.floor(ratio) : ratio;
    return { shift: height * progress, opacity: 1 - progress };
}
