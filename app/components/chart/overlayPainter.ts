import { Align, Canvas, Paint, Path, Style } from '@nativescript-community/ui-canvas';
import type { FontMetrics } from '@nativescript-community/ui-canvas';
import type { LineChart } from '@nativescript-community/ui-chart/charts';
import type { LineDataSet } from '@nativescript-community/ui-chart/data/LineDataSet';
import type { Transformer } from '@nativescript-community/ui-chart/utils/Transformer';
import { MARK_HEIGHT, laneTop, markLanes } from '~/components/chart/chartLogic';
import { convertElevation } from '~/helpers/formatter';
import type { AscentSegment, DirectionWayPoint, RouteProfile } from '~/models/Item';
import type { ProfileBracket, ProfileFillStop, ProfileMark } from '~/routeFeatures/registry';

/** how high over the plot the climb brackets stand, and how tall their ends are */
const BRACKET_ROW = 33;
const BRACKET_END = 4;
const PLATE_PADDING = 4;
const PLATE_RADIUS = 3;
const MARK_MIN_WIDTH = 4;
// the markers of the profile: a ring on a summit, a numbered disc on a stop of the route
const RING_RADIUS = 5;
const RING_WIDTH = 2;
const SUMMIT_GAP = 4;
const STOP_RADIUS = 7;

/** Where the chart puts its plot and how a distance or an elevation turns into a pixel of it. */
export interface PlotView {
    contentBottom: number;
    contentLeft: number;
    contentRight: number;
    contentTop: number;
    pixelX: (distance: number) => number;
    pixelY: (elevation: number) => number;
}

type ProfileData = RouteProfile['data'];

/** What the chart lays over the profile: climb brackets over the curve, summits and stops on it, attention marks in a band under the plot. */
export class OverlayPainter {
    private readonly overlayPaint = new Paint();
    private readonly overlayFillPaint = new Paint();
    private readonly overlayTextPaint = new Paint();
    private readonly markerPaint = new Paint();
    private readonly markerRingPaint = new Paint();
    private readonly markerTextPaint = new Paint();
    private metrics: FontMetrics;

    constructor() {
        this.overlayPaint.setStyle(Style.STROKE);
        this.overlayPaint.setStrokeWidth(1.5);
        this.overlayFillPaint.setStyle(Style.FILL);
        this.overlayTextPaint.setFontWeight('bold');
        this.overlayTextPaint.setTextAlign(Align.LEFT);
        this.markerPaint.setStyle(Style.FILL);
        this.markerRingPaint.setStyle(Style.STROKE);
        this.markerTextPaint.setFontWeight('bold');
        this.markerTextPaint.setTextAlign(Align.CENTER);
    }

    /** The ink and text size of a frame: before the brackets and the summits, which are written with them. */
    prepare(ink: string, fontScale: number) {
        this.overlayPaint.color = ink;
        this.overlayTextPaint.color = ink;
        this.overlayTextPaint.setTextSize(9 * fontScale);
        this.metrics = this.overlayTextPaint.getFontMetrics();
    }

    /** A climb is a bracket over the plot, its category on a plate that sits on the bracket's line. */
    drawBrackets(canvas: Canvas, brackets: ProfileBracket[], { contentLeft, contentRight, contentTop, pixelX }: PlotView, ground: string) {
        const { overlayFillPaint, overlayPaint, overlayTextPaint, metrics } = this;
        const textHeight = metrics.descent - metrics.ascent;
        const bracketY = contentTop - BRACKET_ROW;
        for (const { from, label, to } of brackets) {
            const start = Math.max(contentLeft, pixelX(from));
            const end = Math.min(contentRight, pixelX(to));
            if (end <= start) {
                continue;
            }
            canvas.drawLine(start, bracketY, end, bracketY, overlayPaint);
            canvas.drawLine(start, bracketY, start, bracketY + BRACKET_END, overlayPaint);
            canvas.drawLine(end, bracketY, end, bracketY + BRACKET_END, overlayPaint);
            if (label) {
                const width = overlayTextPaint.measureText(label) + PLATE_PADDING * 2;
                const left = Math.min(Math.max((start + end - width) / 2, contentLeft), contentRight - width);
                const top = bracketY - textHeight / 2 - 1;
                overlayFillPaint.color = ground;
                canvas.drawRoundRect(left, top, left + width, top + textHeight + 2, PLATE_RADIUS, PLATE_RADIUS, overlayFillPaint);
                canvas.drawRoundRect(left, top, left + width, top + textHeight + 2, PLATE_RADIUS, PLATE_RADIUS, overlayPaint);
                canvas.drawText(label, left + PLATE_PADDING, top + 1 - metrics.ascent, overlayTextPaint);
            }
        }
    }

    /** The top of each ascent: a ring on the curve and its elevation over it. */
    drawSummits(canvas: Canvas, ascents: AscentSegment[], data: ProfileData, { contentLeft, contentRight, pixelX, pixelY }: PlotView, { accent, ground }: { accent: string; ground: string }) {
        const { markerPaint, markerRingPaint, metrics, overlayTextPaint } = this;
        markerRingPaint.color = accent;
        markerRingPaint.setStrokeWidth(RING_WIDTH);
        markerPaint.color = ground;
        for (const { highestElevation, highestPointIndex } of ascents) {
            const summit = data[highestPointIndex];
            const x = summit && pixelX(summit.d);
            if (!summit || x < contentLeft || x > contentRight) {
                continue;
            }
            const y = pixelY(summit.a);
            canvas.drawCircle(x, y, RING_RADIUS, markerPaint);
            canvas.drawCircle(x, y, RING_RADIUS, markerRingPaint);
            const text = convertElevation(highestElevation);
            const left = Math.min(x - overlayTextPaint.measureText(text) / 2, canvas.getWidth() - overlayTextPaint.measureText(text) - 2);
            canvas.drawText(text, Math.max(left, contentLeft), y - RING_RADIUS - SUMMIT_GAP - metrics.descent, overlayTextPaint);
        }
    }

    /** The stops of the route, numbered along it. */
    drawStops(
        canvas: Canvas,
        waypoints: DirectionWayPoint[],
        data: ProfileData,
        { contentLeft, contentRight, pixelX, pixelY }: PlotView,
        { fontScale, ground, ink }: { fontScale: number; ground: string; ink: string }
    ) {
        const { markerPaint, markerRingPaint, markerTextPaint } = this;
        markerTextPaint.setTextSize(9 * fontScale);
        const textMetrics = markerTextPaint.getFontMetrics();
        markerRingPaint.color = ground;
        markerRingPaint.setStrokeWidth(1.5);
        let stop = 0;
        for (const { properties } of waypoints) {
            const point = properties.showOnMap && properties.index > 0 ? data[properties.index] : null;
            if (!point) {
                continue;
            }
            stop++;
            const x = pixelX(point.d);
            if (x < contentLeft || x > contentRight) {
                continue;
            }
            const y = pixelY(point.a);
            markerPaint.color = ink;
            canvas.drawCircle(x, y, STOP_RADIUS, markerPaint);
            canvas.drawCircle(x, y, STOP_RADIUS, markerRingPaint);
            markerTextPaint.color = ground;
            canvas.drawText(String(stop), x, y - (textMetrics.ascent + textMetrics.descent) / 2, markerTextPaint);
        }
    }

    /** What needs attention, a row of each kind under the plot. */
    drawMarks(canvas: Canvas, marks: ProfileMark[], { contentBottom, contentLeft, contentRight, pixelX }: PlotView, greys: boolean, markHeight = MARK_HEIGHT) {
        const { overlayFillPaint } = this;
        const lanes = markLanes(marks);
        for (const { color, from, kind, to } of marks) {
            const start = Math.max(contentLeft, pixelX(from));
            const end = Math.min(contentRight, pixelX(to));
            if (end < contentLeft || start > contentRight) {
                continue;
            }
            overlayFillPaint.color = greys ? '#000000' : color;
            const top = contentBottom + laneTop(lanes.indexOf(kind));
            canvas.drawRoundRect(start, top, Math.max(end, start + MARK_MIN_WIDTH), top + markHeight, markHeight / 2, markHeight / 2, overlayFillPaint);
        }
    }

    /**
     * On e-ink the fill is not coloured: the colours of the grades are greys that look alike. A grade is a shade of black, the more the
     * steeper, and a surface or a road has its own shades. Clipped to the area under the curve.
     */
    drawEInkFill(
        canvas: Canvas,
        chartView: LineChart,
        { data, shades, stops }: { data: ProfileData | undefined; shades: string[]; stops: ProfileFillStop[] | null },
        set: LineDataSet,
        spline: Path,
        trans: Transformer,
        min: number,
        max: number,
        superMethod: () => void
    ) {
        if (!stops?.length || !data?.length) {
            superMethod();
            return;
        }
        const { contentBottom, contentLeft, contentRight, contentTop } = chartView.viewPortHandler;
        // what the renderer hands over is the curve alone, in values rather than pixels: the area under it is closed down to the fill's
        // line the way the renderer does it, then made pixels
        const area = new Path();
        area.addPath(spline);
        const fillMin = set.fillFormatter.getFillLinePosition(set, chartView);
        area.lineTo(max, fillMin);
        area.lineTo(min, fillMin);
        area.close();
        trans.pathValueToPixel(area);
        canvas.save();
        canvas.clipPath(area);
        stops.forEach((stop, index) => {
            const left = Math.max(contentLeft, trans.getPixelForValues(data[stop.d].d, 0).x);
            const right = Math.min(contentRight, trans.getPixelForValues(data[stops[index + 1]?.d ?? data.length - 1].d, 0).x);
            if (right <= left) {
                return;
            }
            if (shades[index]) {
                this.overlayFillPaint.color = shades[index];
                canvas.drawRect(left, contentTop, right, contentBottom, this.overlayFillPaint);
            }
        });
        canvas.restore();
    }
}
