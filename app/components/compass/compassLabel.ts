export interface LabelBox {
    left: number;
    top: number;
    right: number;
    bottom: number;
}
export interface Disc {
    x: number;
    y: number;
    radius: number;
}
export type LabelSide = 'below' | 'above' | 'left' | 'right';

/** the room between a point and its label */
const SIDE_GAP = 10;
/** the room of the black plate around the text */
const PLATE_PADDING_X = 2;
const PLATE_PADDING_Y = 1;
const SIDES: LabelSide[] = ['below', 'above', 'right', 'left'];

/** The plates a label of `width` x `height` can take around a point at the origin, the `preferred` side first. */
export function labelBoxes(width: number, height: number, preferred: LabelSide): LabelBox[] {
    const plateWidth = width + PLATE_PADDING_X * 2;
    const plateHeight = height + PLATE_PADDING_Y * 2;
    const box = (side: LabelSide): LabelBox => {
        switch (side) {
            case 'below':
                return { left: -plateWidth / 2, top: SIDE_GAP - PLATE_PADDING_Y, right: plateWidth / 2, bottom: SIDE_GAP - PLATE_PADDING_Y + plateHeight };
            case 'above':
                return { left: -plateWidth / 2, top: -SIDE_GAP - height - PLATE_PADDING_Y, right: plateWidth / 2, bottom: -SIDE_GAP - height - PLATE_PADDING_Y + plateHeight };
            case 'right':
                return { left: SIDE_GAP - PLATE_PADDING_X, top: -plateHeight / 2, right: SIDE_GAP - PLATE_PADDING_X + plateWidth, bottom: plateHeight / 2 };
            case 'left':
                return { left: -SIDE_GAP + PLATE_PADDING_X - plateWidth, top: -plateHeight / 2, right: -SIDE_GAP + PLATE_PADDING_X, bottom: plateHeight / 2 };
        }
    };
    return [preferred, ...SIDES.filter((side) => side !== preferred)].map(box);
}

export function touchesDisc(box: LabelBox, disc: Disc) {
    const nearestX = Math.max(box.left, Math.min(disc.x, box.right));
    const nearestY = Math.max(box.top, Math.min(disc.y, box.bottom));
    return (disc.x - nearestX) ** 2 + (disc.y - nearestY) ** 2 < disc.radius ** 2;
}

/** The first of the `boxes` that covers none of the `discs` (the glyphs of the dial), else the one that covers the fewest. */
export function pickLabelBox(boxes: LabelBox[], discs: Disc[]) {
    let best = boxes[0];
    let bestCount = Infinity;
    for (const box of boxes) {
        const count = discs.filter((disc) => touchesDisc(box, disc)).length;
        if (count === 0) {
            return box;
        }
        if (count < bestCount) {
            best = box;
            bestCount = count;
        }
    }
    return best;
}
