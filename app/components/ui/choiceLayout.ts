/**
 * Where the items of a `ChoiceBar` sit in `width`: the chosen one takes `weight` shares, the others one, `gap` between them.
 * Positions, not columns: the bar moves its items from one layout to the next.
 */
export function choiceLayout(count: number, selected: number, width: number, gap = 2, weight = 2.6): { x: number; w: number }[] {
    if (count <= 0) {
        return [];
    }
    const unit = Math.max(0, (width - gap * (count - 1)) / (count - 1 + weight));
    let x = 0;
    return Array.from({ length: count }, (_, index) => {
        const w = index === selected ? unit * weight : unit;
        const item = { x, w };
        x += w + gap;
        return item;
    });
}
