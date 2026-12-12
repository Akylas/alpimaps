/** What the navigation profile draws for the rider: the way done dimmed, a progress bar along the foot of the plot, and the rider on the line. On e-ink, which dithers a wash, no wash. */
import { Cap, Paint, Style } from '@nativescript-community/ui-canvas';
import { Color } from '@nativescript/core';
import type { ProfileOverlay } from '~/routeFeatures/registry';

const WASH_ALPHA = 110;
const LINE_WIDTH = 2;
const BAR_WIDTH = 4;
const BAR_INSET = 4;
const BAR_DOT_RADIUS = 7;
const CURVE_DOT_RADIUS = 5;
const RING_WIDTH = 2.5;
const TRACK_ALPHA = 60;

const washPaint = new Paint();
washPaint.setStyle(Style.FILL);
const linePaint = new Paint();
linePaint.setStyle(Style.STROKE);
linePaint.setStrokeWidth(LINE_WIDTH);
const barPaint = new Paint();
barPaint.setStyle(Style.STROKE);
barPaint.setStrokeWidth(BAR_WIDTH);
barPaint.setStrokeCap(Cap.ROUND);
const dotPaint = new Paint();
dotPaint.setStyle(Style.FILL);
const ringPaint = new Paint();
ringPaint.setStyle(Style.STROKE);
ringPaint.setStrokeWidth(RING_WIDTH);

/** `rider` is read at each draw, so the rider moving needs a redraw of the chart and not a new overlay. `inner` is the lens' own, drawn under. */
export function pastOverlay(rider: () => { d: number; a: number } | null, inner: () => ProfileOverlay | null): ProfileOverlay {
    return {
        draw(canvas, view) {
            inner()?.draw(canvas, view);
            const position = rider();
            if (!position) {
                return;
            }
            const riderX = Math.min(Math.max(view.pixelX(position.d), view.contentLeft), view.contentRight);
            if (!view.isEInk && riderX > view.contentLeft) {
                washPaint.color = new Color(view.background).setAlpha(WASH_ALPHA).hex;
                canvas.drawRect(view.contentLeft, view.contentTop, riderX, view.contentBottom, washPaint);
            }
            const barY = view.contentBottom - BAR_INSET;
            barPaint.color = new Color(view.ink).setAlpha(TRACK_ALPHA).hex;
            canvas.drawLine(view.contentLeft + BAR_DOT_RADIUS, barY, view.contentRight - BAR_DOT_RADIUS, barY, barPaint);
            barPaint.color = view.accent;
            canvas.drawLine(view.contentLeft + BAR_DOT_RADIUS, barY, Math.max(riderX, view.contentLeft + BAR_DOT_RADIUS), barY, barPaint);
            linePaint.color = view.accent;
            const curveY = view.pixelY(position.a);
            canvas.drawLine(riderX, view.contentTop, riderX, barY, linePaint);
            dotPaint.color = view.background;
            ringPaint.color = view.accent;
            canvas.drawCircle(riderX, curveY, CURVE_DOT_RADIUS, dotPaint);
            canvas.drawCircle(riderX, curveY, CURVE_DOT_RADIUS, ringPaint);
            dotPaint.color = view.accent;
            ringPaint.color = view.background;
            canvas.drawCircle(riderX, barY, BAR_DOT_RADIUS, dotPaint);
            canvas.drawCircle(riderX, barY, BAR_DOT_RADIUS, ringPaint);
            dotPaint.color = view.background;
            canvas.drawCircle(riderX, barY, BAR_DOT_RADIUS / 3, dotPaint);
        }
    };
}
