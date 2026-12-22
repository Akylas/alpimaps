import { Align, Canvas, Paint } from '@nativescript-community/ui-canvas';
import type { LineChart } from '@nativescript-community/ui-chart/charts';
import { LimitLine } from '@nativescript-community/ui-chart/components/LimitLine';
import { axisElevations, endLabelCrowded } from '~/components/chart/axisMarks';
import { isEInk } from '~/helpers/theme';
import type { RouteProfile } from '~/models/Item';

/** An elevation the way the axis writes it: no unit. */
const axisNumber = (meters: number) => Math.round(meters).toLocaleString();
const AXIS_TEXT_SIZE = 10;
/** the room left of the plot for the elevations of the axis, which the lines of the plot write: the widest of the route's */
const AXIS_LABEL_GAP = 6;
const axisLabelPaint = new Paint();
axisLabelPaint.setTextAlign(Align.RIGHT);

/**
 * A limit line that is none: the axis draws its limit lines last, over the data, the plates and the axis, so
 * this is the way to the top layer. It is added after the plates.
 */
export class OverlayLimitLine extends LimitLine {
    constructor(limit: number) {
        super(limit, '');
    }
}

/** An elevation line, dotted over the plot, whose label the axis custom renderer writes in the room left of it. */
export class ElevationLimitLine extends LimitLine {
    constructor(
        limit: number,
        public elevationLabel: string
    ) {
        super(limit, '');
    }
}

/** The elevations the axis marks, a dotted line and its figure each, and the overlay over them. */
export function setElevationLimitLines(leftAxis: LineChart['leftAxis'], min: number, max: number, lineColor: string) {
    leftAxis.removeAllLimitLines();
    axisElevations(min, max).forEach((elevation) => {
        const limitLine = new ElevationLimitLine(elevation, axisNumber(elevation));
        limitLine.lineColor = lineColor;
        limitLine.enableDashedLine(1.5, 3.5, 0);
        limitLine.lineWidth = 1;
        leftAxis.addLimitLine(limitLine);
    });
    leftAxis.addLimitLine(new OverlayLimitLine(max));
}

/** The room left of the plot for the elevations of the axis, which the lines of the plot write: the widest of the route's. */
export function axisRoom(profile: RouteProfile | undefined, fontScale: number) {
    if (!profile?.min) {
        return 0;
    }
    axisLabelPaint.textSize = AXIS_TEXT_SIZE * fontScale;
    return Math.max(...axisElevations(profile.min[1], profile.max[1]).map((elevation) => axisLabelPaint.measureText(axisNumber(elevation)))) + AXIS_LABEL_GAP;
}

/** What the axis draws of a limit line that is not the overlay: the line, and for an elevation its figure in the room left of the plot. */
export function drawAxisLimitLine(
    c: Canvas,
    limitLine: LimitLine,
    rect: { left: number; top: number; right: number; bottom: number },
    y: number,
    paint: Paint,
    { fontScale, textColor }: { fontScale: number; textColor: string }
) {
    // a zoomed chart shows a stretch of the route: its extremes may be out of view
    if (limitLine instanceof ElevationLimitLine && (y < rect.top - 1 || y > rect.bottom + 1)) {
        return;
    }
    c.drawLine(rect.left, y, rect.right, y, paint);
    if (limitLine instanceof ElevationLimitLine) {
        axisLabelPaint.textSize = AXIS_TEXT_SIZE * fontScale;
        axisLabelPaint.color = textColor;
        const metrics = axisLabelPaint.getFontMetrics();
        c.drawText(limitLine.elevationLabel, rect.left - AXIS_LABEL_GAP, y - (metrics.ascent + metrics.descent) / 2, axisLabelPaint);
    }
}

const distanceLabelPaint = new Paint();
/** the pixels kept between two labels of the distance axis, besides their width */
const DISTANCE_LABEL_GAP = 6;

/** A label of the distance axis, none when it is the one the axis adds at its end and it would touch the step before it. */
export function distanceAxisLabel(chart: LineChart, label: string, value: number, interval: number, textSize: number) {
    const { contentLeft, contentRight } = chart.viewPortHandler;
    const { max, min } = chart.xAxisRenderer.getCurrentMinMax();
    distanceLabelPaint.textSize = textSize;
    const width = Math.max(...label.split('\n').map((line) => distanceLabelPaint.measureText(line)));
    return endLabelCrowded(value, interval, (contentRight - contentLeft) / (max - min), width + DISTANCE_LABEL_GAP) ? '' : label;
}

/** A label of the distance axis as it draws it: the distance, the clock time under it in a lighter ink. */
export function drawDistanceLabel(c: Canvas, label: string, labelX: number, labelY: number, paint: Paint, clockInk: string) {
    const [distanceLine, clockLine] = label.split('\n');
    const metrics = paint.getFontMetrics();
    const lineHeight = metrics.descent - metrics.ascent;
    // half a pixel lower, clear of the marks under the plot
    const baseline = labelY - metrics.ascent + 0.5;
    c.drawText(distanceLine, labelX, baseline, paint);
    if (clockLine) {
        const color = paint.getColor();
        paint.setColor(isEInk ? color : clockInk);
        c.drawText(clockLine, labelX, baseline + lineHeight, paint);
        paint.setColor(color);
    }
}
