/** What the navigation profile draws for the rider: the way done dimmed and as a line along the foot of the plot, a ringed handle on the curve with a line up from it, and "now" under it. On e-ink, which dithers a wash, no wash. */
import { Align, Cap, Paint, Style } from '@nativescript-community/ui-canvas';
import { Color } from '@nativescript/core';
import { lc } from '~/helpers/locale';
import type { ProfileOverlay } from '~/routeFeatures/registry';

const WASH_ALPHA = 110;
const LINE_WIDTH = 1.5;
const PROGRESS_WIDTH = 3;
const HANDLE_RADIUS = 6;
const HANDLE_WIDTH = 2.5;
const LABEL_GAP = 4;
const LABEL_SIZE = 9;
const TRACK_ALPHA = 60;

const washPaint = new Paint();
washPaint.setStyle(Style.FILL);
const linePaint = new Paint();
linePaint.setStyle(Style.STROKE);
linePaint.setStrokeWidth(LINE_WIDTH);
const progressPaint = new Paint();
progressPaint.setStyle(Style.STROKE);
progressPaint.setStrokeCap(Cap.ROUND);
const handlePaint = new Paint();
handlePaint.setStyle(Style.FILL);
const handleRingPaint = new Paint();
handleRingPaint.setStyle(Style.STROKE);
handleRingPaint.setStrokeWidth(HANDLE_WIDTH);
const labelPaint = new Paint();
labelPaint.setFontWeight('bold');
labelPaint.setTextAlign(Align.CENTER);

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
            const barY = view.contentBottom - PROGRESS_WIDTH / 2;
            progressPaint.setStrokeWidth(PROGRESS_WIDTH);
            progressPaint.color = new Color(view.ink).setAlpha(TRACK_ALPHA).hex;
            canvas.drawLine(view.contentLeft, barY, view.contentRight, barY, progressPaint);
            progressPaint.color = view.accent;
            canvas.drawLine(view.contentLeft + PROGRESS_WIDTH / 2, barY, Math.max(riderX, view.contentLeft + PROGRESS_WIDTH / 2), barY, progressPaint);
            const curveY = view.pixelY(position.a);
            linePaint.color = view.accent;
            canvas.drawLine(riderX, view.contentTop, riderX, curveY - HANDLE_RADIUS, linePaint);
            handlePaint.color = view.isEInk ? '#ffffff' : view.background;
            handleRingPaint.color = view.accent;
            canvas.drawCircle(riderX, curveY, HANDLE_RADIUS, handlePaint);
            canvas.drawCircle(riderX, curveY, HANDLE_RADIUS, handleRingPaint);
            labelPaint.setTextSize(LABEL_SIZE * view.fontScale);
            labelPaint.color = view.accent;
            const label = lc('now').toUpperCase();
            // a rider at the start of the route would leave half of the label out of the chart
            const halfLabel = labelPaint.measureText(label) / 2;
            const labelX = Math.min(Math.max(riderX, view.contentLeft + halfLabel), view.contentRight - halfLabel);
            canvas.drawText(label, labelX, view.contentBottom + LABEL_GAP - labelPaint.getFontMetrics().ascent, labelPaint);
        }
    };
}
