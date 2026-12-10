// Settings rows drawn as grouped cards: each run of rows between section headers becomes one
// rounded card, drawn by the row itself so the shared settings page needs no change.
import { Canvas, CanvasView, Direction, Paint, Path, Style } from '@nativescript-community/ui-canvas';
import { get } from 'svelte/store';
import { isEInk } from '~/helpers/theme';
import { colors } from '~/variables';

/** Distance from the screen edge to the card, and from the card to the row text. */
export const CARD_INSET = 12;
export const CARD_PADDING = 16;
const CARD_RADIUS = 16;

const NOT_IN_CARD = ['header', 'sectionheader'];

const fillPaint = new Paint();
const strokePaint = new Paint();
strokePaint.style = Style.STROKE;
strokePaint.strokeWidth = 1;

// a circle's quarter as a cubic curve
const ARC = 0.5523;

/** What lies between a card's corner and its rounded corner, in the page colour. `dx`, `dy`: which way the card extends. */
function drawCornerPatch(canvas: Canvas, x: number, y: number, dx: number, dy: number) {
    const path = new Path();
    path.moveTo(x, y);
    path.lineTo(x + dx * CARD_RADIUS, y);
    path.cubicTo(x + dx * CARD_RADIUS * (1 - ARC), y, x, y + dy * CARD_RADIUS * (1 - ARC), x, y + dy * CARD_RADIUS);
    path.close();
    canvas.drawPath(path, fillPaint);
}

// The row's own background is the card colour: onDraw runs after the row's children on Android, so a card
// filled here would cover the text. The page colour is painted around the card instead, in plain rects and
// corner patches: iOS has no inverse fill, no even-odd on a bezier path, no per-corner radii.
function drawCardRow(first: boolean, last: boolean, withIcon: boolean, { canvas }: { canvas: Canvas; object: CanvasView }) {
    const { colorCanvas, colorHairline } = get(colors);
    const width = canvas.getWidth();
    const height = canvas.getHeight();
    const top = first ? 4 : 0;
    const bottom = last ? height - 4 : height;
    fillPaint.color = colorCanvas;
    canvas.drawRect(0, 0, CARD_INSET, height, fillPaint);
    canvas.drawRect(width - CARD_INSET, 0, width, height, fillPaint);
    if (first) {
        canvas.drawRect(CARD_INSET, 0, width - CARD_INSET, top, fillPaint);
        drawCornerPatch(canvas, CARD_INSET, top, 1, 1);
        drawCornerPatch(canvas, width - CARD_INSET, top, -1, 1);
    }
    if (last) {
        canvas.drawRect(CARD_INSET, bottom, width - CARD_INSET, height, fillPaint);
        drawCornerPatch(canvas, CARD_INSET, bottom, 1, -1);
        drawCornerPatch(canvas, width - CARD_INSET, bottom, -1, -1);
    }
    if (isEInk) {
        // one radius, the corners a row does not own pushed out of its canvas
        const outline = new Path();
        outline.addRoundRect(CARD_INSET, first ? top : -CARD_RADIUS, width - CARD_INSET, last ? bottom : height + CARD_RADIUS, CARD_RADIUS, CARD_RADIUS, Direction.CW);
        strokePaint.color = colorHairline;
        canvas.drawPath(outline, strokePaint);
    }
    if (!last) {
        strokePaint.color = colorHairline;
        // from the text: an icon tile sits in the padding (40 wide, 14 before the text)
        canvas.drawLine(CARD_INSET + CARD_PADDING + (withIcon ? 54 : 0), height - 0.5, width - CARD_INSET, height - 0.5, strokePaint);
    }
}

/** Marks each row with its place in its card; header rows are left as they are. */
export function groupRows<T extends { type?: string; icon?: string; onDraw?: Function }>(rows: T[]): T[] {
    return rows.map((row, index) => {
        if (NOT_IN_CARD.includes(row.type)) {
            return row;
        }
        const previous = rows[index - 1];
        const next = rows[index + 1];
        const first = !previous || NOT_IN_CARD.includes(previous.type);
        const last = !next || NOT_IN_CARD.includes(next.type);
        return { ...row, onDraw: (_item, event) => drawCardRow(first, last, !!row.icon, event) };
    });
}
