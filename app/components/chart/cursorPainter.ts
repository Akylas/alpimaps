import { Align, Canvas, Cap, Paint, Style } from '@nativescript-community/ui-canvas';
import { isEInk } from '~/helpers/theme';

const BUBBLE_GAP = 4;
const BUBBLE_PADDING = 7;
const BUBBLE_RADIUS = 5;
const BUBBLE_INK = '#14181B';
const PROGRESS_WIDTH = 3;
const START_DOT_RADIUS = 4.5;
const HANDLE_RADIUS = 6;
const HANDLE_WIDTH = 2.5;

/**
 * The cursor: the way done as a line along the plot's foot up to it, a line up from there to a dark bubble that says where the
 * point is, and a ringed handle on the curve.
 */
export class CursorPainter {
    /** what the bubble says, a line each: none while the cursor is shown without it */
    bubble: string[] = null;
    bubbleBounds: { left: number; top: number; right: number; bottom: number } = null;
    /** where the last draw put the cursor */
    x = 0;
    y = 0;
    /** the cursor was drawn in this frame: what goes with it is only drawn with it */
    shown = false;

    private readonly cursorPaint = new Paint();
    private readonly bubblePaint = new Paint();
    private readonly bubbleTextPaint = new Paint();
    private readonly progressPaint = new Paint();
    private readonly handlePaint = new Paint();
    private readonly handleRingPaint = new Paint();

    constructor() {
        this.cursorPaint.setStrokeWidth(1.5);
        this.bubblePaint.setStyle(Style.FILL);
        this.bubbleTextPaint.setFontWeight('bold');
        this.bubbleTextPaint.setTextAlign(Align.LEFT);
        this.progressPaint.setStyle(Style.STROKE);
        this.progressPaint.setStrokeWidth(PROGRESS_WIDTH);
        this.progressPaint.setStrokeCap(Cap.ROUND);
        this.handlePaint.setStyle(Style.FILL);
        this.handleRingPaint.setStyle(Style.STROKE);
        this.handleRingPaint.setStrokeWidth(HANDLE_WIDTH);
    }

    draw(
        canvas: Canvas,
        {
            accent,
            contentBottom,
            contentLeft,
            contentRight,
            contentTop,
            fontScale,
            ground
        }: { accent: string; ground: string; contentBottom: number; contentLeft: number; contentRight: number; contentTop: number; fontScale: number }
    ) {
        const { bubble, bubblePaint, bubbleTextPaint, cursorPaint, handlePaint, handleRingPaint, progressPaint } = this;
        const x = Math.min(Math.max(this.x, contentLeft), contentRight);
        progressPaint.color = accent;
        canvas.drawLine(contentLeft, contentBottom, x, contentBottom, progressPaint);
        handlePaint.color = accent;
        canvas.drawCircle(contentLeft, contentBottom, START_DOT_RADIUS, handlePaint);
        let lineTop = contentTop;
        this.bubbleBounds = null;
        if (bubble) {
            bubbleTextPaint.setTextSize(11 * fontScale);
            const metrics = bubbleTextPaint.getFontMetrics();
            const lineHeight = metrics.descent - metrics.ascent;
            const width = Math.max(...bubble.map((line) => bubbleTextPaint.measureText(line))) + BUBBLE_PADDING * 2;
            const height = lineHeight * bubble.length + 6;
            const left = Math.min(Math.max(x - width / 2, 2), canvas.getWidth() - width - 2);
            const top = contentTop - BUBBLE_GAP - height;
            bubblePaint.color = isEInk ? '#000000' : BUBBLE_INK;
            canvas.drawRoundRect(left, top, left + width, top + height, BUBBLE_RADIUS, BUBBLE_RADIUS, bubblePaint);
            bubbleTextPaint.color = '#ffffff';
            bubble.forEach((line, position) => canvas.drawText(line, left + BUBBLE_PADDING, top + 3 - metrics.ascent + position * lineHeight, bubbleTextPaint));
            this.bubbleBounds = { left, top, right: left + width, bottom: top + height };
            lineTop = top + height;
        }
        cursorPaint.color = accent;
        canvas.drawLine(x, lineTop, x, contentBottom, cursorPaint);
        handlePaint.color = ground;
        canvas.drawCircle(x, this.y, HANDLE_RADIUS, handlePaint);
        handleRingPaint.color = accent;
        canvas.drawCircle(x, this.y, HANDLE_RADIUS, handleRingPaint);
    }
}
