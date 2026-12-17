<script lang="ts">
    import { packageService } from '~/services/PackageService';
    import { createNativeAttributedString } from '@nativescript-community/text';
    import { Align, Canvas, Cap, DashPathEffect, LayoutAlignment, Paint, Path, StaticLayout, Style } from '@nativescript-community/ui-canvas';
    import { LineChart } from '@nativescript-community/ui-chart/charts';
    import type { HighlightEventData } from '@nativescript-community/ui-chart/charts/Chart';
    import { XAxisPosition } from '@nativescript-community/ui-chart/components/XAxis';
    import { AxisDependency } from '@nativescript-community/ui-chart/components/YAxis';
    import { Rounding } from '@nativescript-community/ui-chart/data/DataSet';
    import type { Entry } from '@nativescript-community/ui-chart/data/Entry';
    import { LineData } from '@nativescript-community/ui-chart/data/LineData';
    import { LineDataSet, Mode } from '@nativescript-community/ui-chart/data/LineDataSet';
    import { Highlight } from '@nativescript-community/ui-chart/highlight/Highlight';
    import type { Transformer } from '@nativescript-community/ui-chart/utils/Transformer';
    import { LimitLine } from '@nativescript-community/ui-chart/components/LimitLine';
    import { ApplicationSettings, Color, Utils } from '@nativescript/core';
    import { createEventDispatcher } from '@shared/utils/svelte/ui';
    import { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { convertDurationSeconds, convertElevation, formatDistance } from '~/helpers/formatter';
    import { getBounds } from '~/helpers/geolib';
    import { isEInk, onThemeChanged } from '~/helpers/theme';
    import { lensInGreys } from '~/stores/mapStore';
    import { getMapContext } from '~/mapModules/MapModule';
    import type { IItem as Item } from '~/models/Item';
    import type { ProfileBracket, ProfileFillStop, ProfileMark, ProfileOverlay } from '~/routeFeatures/registry';
    import { showError } from '@shared/utils/showError';
    import { gradeBucketIndex, gradeColor, gradeShades } from '~/utils/grade';
    import { colors, fontScale, fonts } from '~/variables';
    import { lc } from '~/helpers/locale';
    import { SDK_VERSION } from '@akylas/nativescript/utils';
    import { axisElevations } from '~/components/chart/axisMarks';
    let { colorBackground, colorOnSurface, colorOnSurfaceVariant, colorOnSurfaceVariant2, colorOutline, colorOutlineVariant, colorPrimary } = $colors;
    $: ({ colorBackground, colorOnSurface, colorOnSurfaceVariant, colorOnSurfaceVariant2, colorOutline, colorOutlineVariant, colorPrimary } = $colors);
    // the axis labels are the secondary ink, black on e-ink
    $: axisTextColor = isEInk ? colorOnSurface : colorOnSurfaceVariant;

    /** what ui-chart fills a line set with by default, out of 255 */
    const DEFAULT_FILL_ALPHA = 85;
    /** the line carries the colour of a section at full strength, its fill is the wash under it */
    const GRADE_FILL_ALPHA = 95;
    /** a lens that has its own colours (a surface, a road) is read from its fill as much as from the line */
    const LENS_FILL_ALPHA = 150;
    /** a lens that lays its own drawing over the profile leaves the grades this much of their fill */
    const FADED_FILL_SHARE = 0.38;

    /** km between x labels: whatever gives about four of them */
    const xintervals = [0.1, 0.2, 0.5, 1, 2, 3, 5, 10, 15, 20, 25, 50, 100];
    const X_LABEL_COUNT = 4;
    function closestUpper(arr: number[], target: number): number | undefined {
        return arr.filter((x) => x >= target).sort((a, b) => a - b)[0];
    }

    // the shared dispatcher hands the payload itself to the listener, not a `CustomEvent`
    interface $$Events {
        highlight: { lat: number; lon: number; highlight: Highlight<Entry> };
        /** the cursor's point and, when the sheet knows them, the figures to the end of the route. `null`: no cursor */
        /** a tap on an attention mark: its index in `marks` */
        mark: { index: number };
        cursor: {
            index: number;
            entry: { d: number; a: number; g?: number };
            remainingDistance?: number;
            remainingTime?: number;
            dplus?: number;
            dmin?: number;
        } | null;
    }
    const dispatch = createEventDispatcher<$$Events>();
    const mapContext = getMapContext();
    const greys = lensInGreys();

    const cursorPaint = new Paint();
    cursorPaint.setStrokeWidth(1.5);
    const highlightPaint = new Paint();
    highlightPaint.setColor('#aaa');
    highlightPaint.setStrokeWidth(1);
    highlightPaint.setTextSize(10);

    const nstringPaint = new Paint();
    nstringPaint.setColor('#aaa');
    nstringPaint.setStrokeWidth(1);
    nstringPaint.setTextSize(12);

    // what the lens lays over the profile: climb brackets over the curve, attention marks in a band under the plot
    const overlayPaint = new Paint();
    overlayPaint.setStyle(Style.STROKE);
    overlayPaint.setStrokeWidth(1.5);
    const overlayFillPaint = new Paint();
    overlayFillPaint.setStyle(Style.FILL);
    const overlayTextPaint = new Paint();
    overlayTextPaint.setFontWeight('bold');
    overlayTextPaint.setTextAlign(Align.LEFT);
    /** how high over the plot the climb brackets stand, and how tall their ends are */
    const BRACKET_ROW = 33;
    const BRACKET_END = 4;
    const PLATE_PADDING = 4;
    const PLATE_RADIUS = 3;
    // the marks lie in the room the axis labels leave under the plot
    const MARK_GAP = 0;
    const MARK_HEIGHT = 3;
    const MARK_MIN_WIDTH = 4;
    // the second row is lifted 2 px: it overlaps the foot of the first by half a pixel
    const MARK_LANE_GAP = -0.5;
    /** Each kind of mark has a row of its own, in the order the features gave them: two kinds over the same stretch both show. */
    function markLanes() {
        const kinds: string[] = [];
        for (const { kind } of marks) {
            if (!kinds.includes(kind)) {
                kinds.push(kind);
            }
        }
        return kinds;
    }
    const laneTop = (lane: number) => MARK_GAP + lane * (MARK_HEIGHT + MARK_LANE_GAP);
    /** the room over the plot for the brackets, the bubble of the cursor and the summits' figures: without brackets, the last two */
    const OVERLAY_ROOM = 45;
    const OVERLAY_ROOM_NO_BRACKETS = 28;
    /** of the plot's height, the bottom part of it, and what is under it, a tap counts as on the marks */
    const MARK_HIT_HEIGHT = 0.1;
    /**
     * A limit line that is none: the axis draws its limit lines last, over the data, the plates and the axis, so
     * this is the way to the top layer. It is added after the plates.
     */
    class OverlayLimitLine extends LimitLine {
        constructor(limit: number) {
            super(limit, '');
        }
    }
    // the markers of the profile: a ring on a summit, a numbered disc on a stop of the route
    const RING_RADIUS = 5;
    const RING_WIDTH = 2;
    const SUMMIT_GAP = 4;
    const STOP_RADIUS = 7;
    const markerPaint = new Paint();
    markerPaint.setStyle(Style.FILL);
    const markerRingPaint = new Paint();
    markerRingPaint.setStyle(Style.STROKE);
    const markerTextPaint = new Paint();
    markerTextPaint.setFontWeight('bold');
    markerTextPaint.setTextAlign(Align.CENTER);

    function drawOverlay(canvas: Canvas) {
        const chartView = chart?.nativeView;
        // the widget draws the marks and what the lens lays over the plot, and nothing else of the overlay
        if (!chartView || (mini && !marks.length && !overlay)) {
            return;
        }
        const { contentBottom, contentLeft, contentRight, contentTop } = chartView.viewPortHandler;
        const { max, min } = chartView.xAxisRenderer.getCurrentMinMax();
        // the elevations at the plot's foot and top, which a zoom moves
        const axisMinimum = chartView.transformer.getValuesByTouchPoint(contentLeft, contentBottom).y;
        const axisMaximum = chartView.transformer.getValuesByTouchPoint(contentLeft, contentTop).y;
        if (!(max > min) || !(axisMaximum > axisMinimum)) {
            return;
        }
        const pixelX = (distance: number) => contentLeft + ((distance - min) / (max - min)) * (contentRight - contentLeft);
        const pixelY = (elevation: number) => contentBottom - ((elevation - axisMinimum) / (axisMaximum - axisMinimum)) * (contentBottom - contentTop);
        const ink = isEInk ? '#000000' : colorOnSurface;
        const ground = isEInk ? '#ffffff' : colorBackground;
        const accent = isEInk ? colorOnSurface : colorPrimary;
        overlayPaint.color = ink;
        overlayTextPaint.color = ink;
        overlayTextPaint.setTextSize(9 * $fontScale);
        const metrics = overlayTextPaint.getFontMetrics();
        const textHeight = metrics.descent - metrics.ascent;
        overlay?.draw(canvas, { contentBottom, contentLeft, contentRight, contentTop, pixelX, pixelY, xTicks: chartView.xAxis.mEntries.slice(0, chartView.xAxis.mEntryCount), fontScale: $fontScale, isEInk: greys, ink: colorOnSurface, background: colorBackground, accent, iconFontFamily: $fonts.mdi });
        // a climb is a bracket over the plot, its category on a plate that sits on the bracket's line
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
        const data = item?.profile?.data;
        if (!mini && data?.length) {
            // the top of each ascent: a ring on the curve and its elevation over it
            if (showAscents) {
                markerRingPaint.color = accent;
                markerRingPaint.setStrokeWidth(RING_WIDTH);
                markerPaint.color = ground;
                for (const { highestElevation, highestPointIndex } of item.profile.ascents ?? []) {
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
            // the stops of the route, numbered along it
            if (showWaypoints) {
                markerTextPaint.setTextSize(9 * $fontScale);
                const textMetrics = markerTextPaint.getFontMetrics();
                markerRingPaint.color = ground;
                markerRingPaint.setStrokeWidth(1.5);
                let stop = 0;
                for (const { properties } of item.route?.waypoints ?? []) {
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
        }
        const lanes = markLanes();
        for (const { color, from, kind, to } of marks) {
            const start = Math.max(contentLeft, pixelX(from));
            const end = Math.min(contentRight, pixelX(to));
            if (end < contentLeft || start > contentRight) {
                continue;
            }
            overlayFillPaint.color = greys ? '#000000' : color;
            const top = contentBottom + laneTop(lanes.indexOf(kind));
            canvas.drawRoundRect(start, top, Math.max(end, start + MARK_MIN_WIDTH), top + MARK_HEIGHT, MARK_HEIGHT / 2, MARK_HEIGHT / 2, overlayFillPaint);
        }
        if (cursorShown) {
            drawCursor(canvas, { accent, ground, contentBottom, contentLeft, contentTop });
        }
        cursorShown = false;
    }
    /** The attention mark a tap on the bottom edge of the plot, or under it, is on, -1 for none. */
    function markAt(highlight: Highlight<Entry>) {
        const chartView = chart?.nativeView;
        if (!marks.length || !chartView || highlight.yTouchPx === undefined) {
            return -1;
        }
        const { contentBottom, contentTop } = chartView.viewPortHandler;
        if (highlight.yTouchPx < contentBottom - (contentBottom - contentTop) * MARK_HIT_HEIGHT) {
            return -1;
        }
        // over the same stretch, the row the finger is nearest to
        const lanes = markLanes();
        const fromPlot = highlight.yTouchPx - contentBottom;
        let found = -1;
        let foundDistance = Infinity;
        marks.forEach(({ from, kind, to }, index) => {
            if (highlight.x >= from && highlight.x <= to) {
                const distance = Math.abs(fromPlot - (laneTop(lanes.indexOf(kind)) + MARK_HEIGHT / 2));
                if (distance < foundDistance) {
                    found = index;
                    foundDistance = distance;
                }
            }
        });
        return found;
    }

    // the cursor: the way done as a line along the plot's foot up to it, a line up from there to a dark bubble that says where the
    // point is, and a ringed handle on the curve
    const BUBBLE_GAP = 4;
    const BUBBLE_PADDING = 7;
    const BUBBLE_RADIUS = 5;
    const BUBBLE_INK = '#14181B';
    const PROGRESS_WIDTH = 3;
    const START_DOT_RADIUS = 4.5;
    const HANDLE_RADIUS = 6;
    const HANDLE_WIDTH = 2.5;
    const bubblePaint = new Paint();
    bubblePaint.setStyle(Style.FILL);
    const bubbleTextPaint = new Paint();
    bubbleTextPaint.setFontWeight('bold');
    bubbleTextPaint.setTextAlign(Align.LEFT);
    const progressPaint = new Paint();
    progressPaint.setStyle(Style.STROKE);
    progressPaint.setStrokeWidth(PROGRESS_WIDTH);
    progressPaint.setStrokeCap(Cap.ROUND);
    const handlePaint = new Paint();
    handlePaint.setStyle(Style.FILL);
    const handleRingPaint = new Paint();
    handleRingPaint.setStyle(Style.STROKE);
    handleRingPaint.setStrokeWidth(HANDLE_WIDTH);
    /** what the bubble says, a line each: none while the cursor is shown without it */
    let bubble: string[] = null;
    /** where the last draw put the cursor */
    let cursorX = 0;
    let cursorY = 0;
    /** the cursor was drawn in this frame: what goes with it is only drawn with it */
    let cursorShown = false;
    let bubbleBounds: { left: number; top: number; right: number; bottom: number } = null;
    function buildBubble(index: number, entry: { d: number; a: number; g?: number }) {
        const lensNote = note?.(index);
        bubble = [[formatDistance(entry.d), convertElevation(entry.a || 0), (entry.g || 0).toFixed(0) + ' %'].join(' · '), ...(lensNote ? [lensNote] : [])];
    }
    function drawCursor(canvas: Canvas, { accent, contentBottom, contentLeft, contentTop, ground }: { accent: string; ground: string; contentBottom: number; contentLeft: number; contentTop: number }) {
        const x = Math.min(Math.max(cursorX, contentLeft), chart.nativeView.viewPortHandler.contentRight);
        progressPaint.color = accent;
        canvas.drawLine(contentLeft, contentBottom, x, contentBottom, progressPaint);
        handlePaint.color = accent;
        canvas.drawCircle(contentLeft, contentBottom, START_DOT_RADIUS, handlePaint);
        let lineTop = contentTop;
        bubbleBounds = null;
        if (bubble) {
            bubbleTextPaint.setTextSize(11 * $fontScale);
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
            bubbleBounds = { left, top, right: left + width, bottom: top + height };
            lineTop = top + height;
        }
        cursorPaint.color = accent;
        canvas.drawLine(x, lineTop, x, contentBottom, cursorPaint);
        handlePaint.color = ground;
        canvas.drawCircle(x, cursorY, HANDLE_RADIUS, handlePaint);
        handleRingPaint.color = accent;
        canvas.drawCircle(x, cursorY, HANDLE_RADIUS, handleRingPaint);
    }
    /** An elevation the way the axis writes it: no unit. */
    const axisNumber = (meters: number) => Math.round(meters).toLocaleString();
    const AXIS_TEXT_SIZE = 10;
    const axisLabelPaint = new Paint();
    axisLabelPaint.setTextAlign(Align.RIGHT);
    /** An elevation line, dotted over the plot, whose label the axis custom renderer writes in the room left of it. */
    class ElevationLimitLine extends LimitLine {
        constructor(
            limit: number,
            public elevationLabel: string
        ) {
            super(limit, '');
        }
    }

    export let item: Item;
    export let showAscents = true;
    export let showWaypoints = true;
    let chart: NativeViewElementNode<LineChart>;
    export let showProfileGrades = true;
    /** navigation bar widget variant: no axes, labels, limit lines or gestures */
    export let mini = false;
    /** the fill dithers into noise on eink, where the silhouette alone reads better */
    export let filled = true;
    /** profile index range to zoom on, eg the climb underway. Whole route when null */
    export let range: { fromIndex: number; toIndex: number } = null;
    /** the lens card's chart: its cursor's figures leave through the `cursor` event instead of being drawn over it */
    export let inCard = false;
    /** spans marked above the curve, eg the climbs of the lens in use */
    export let brackets: ProfileBracket[] = [];
    /** what the lens in use says of the point under the cursor, for the card that follows it */
    export let note: (index: number) => string | undefined = null;
    /** what needs attention along the route, drawn under the profile and tapped to focus */
    export let marks: ProfileMark[] = [];
    /** the fill's colours when a lens has its own, else the grade's if `showProfileGrades` */
    export let fill: ProfileFillStop[] = null;
    /** the grade fill steps back, for what the lens lays over it */
    export let fade = false;
    /** what a feature draws over the plot: the chart is extendable */
    export let overlay: ProfileOverlay = null;
    /** the clock time the ride is at a distance from the start, meters: said under the distance on the axis. None when the route has no time */
    export let clockAt: ((meters: number) => string) | null = null;
    /** the chart is beside the main map: a picked point is shown on it */
    export let besideMap = true;

    export function clearHighlight() {
        chart?.nativeView?.highlightValues(null);
        bubble = null;
        bubbleBounds = null;
        dispatch('cursor', null);
        // the tiles show what is left from the point: no point, nothing left to show
        !mini && mapContext.mapModule('items').notify({ eventName: 'user_onroute_data', item });
    }

    $: if (chart?.nativeView?.data && range !== undefined) {
        // the widget cuts its axes, the card zooms
        (mini ? applyRange : zoomToRange)(range);
    }

    /** The elevations the axis marks, a dotted line and its figure each, and the overlay over them. */
    function setElevationLimitLines(leftAxis: LineChart['leftAxis'], min: number, max: number) {
        leftAxis.removeAllLimitLines();
        axisElevations(min, max).forEach((elevation) => {
            const limitLine = new ElevationLimitLine(elevation, axisNumber(elevation));
            limitLine.lineColor = colorOutline;
            limitLine.enableDashedLine(1.5, 3.5, 0);
            limitLine.lineWidth = 1;
            leftAxis.addLimitLine(limitLine);
        });
        leftAxis.addLimitLine(new OverlayLimitLine(max));
    }

    /** The widget's stretch: the axes are cut to it. */
    function applyRange(range: { fromIndex: number; toIndex: number }) {
        const chartView = chart?.nativeView;
        const data = item?.profile?.data;
        if (!chartView || !data?.length) {
            return;
        }
        const leftAxis = chartView.leftAxis;
        const xAxis = chartView.xAxis;
        if (!range) {
            xAxis.resetAxisMinimum();
            xAxis.resetAxisMaximum();
            leftAxis.resetAxisMinimum();
            leftAxis.resetAxisMaximum();
        } else {
            const from = Math.max(Math.min(range.fromIndex, data.length - 1), 0);
            const to = Math.max(Math.min(range.toIndex, data.length - 1), from);
            xAxis.axisMinimum = data[from].d;
            xAxis.axisMaximum = data[to].d;
            // the whole route's altitude range would flatten a single climb into a straight line
            let min = Infinity;
            let max = -Infinity;
            for (let index = from; index <= to; index++) {
                min = Math.min(min, data[index].a);
                max = Math.max(max, data[index].a);
            }
            leftAxis.axisMinimum = min;
            leftAxis.axisMaximum = max;
        }
        chartView.invalidate();
    }

    // the whole route's label interval, which a stretch of it replaces while it is in view
    let wholeInterval = 0;
    /** The card's height range is that of the stretch in view, `from` to `to` being profile indexes. */
    function setHeight(from: number, to: number) {
        const chartView = chart?.nativeView;
        const data = item?.profile?.data;
        if (!chartView || !data?.length) {
            return;
        }
        let min = Infinity;
        let max = -Infinity;
        for (let index = Math.max(from, 0); index <= Math.min(to, data.length - 1); index++) {
            min = Math.min(min, data[index].a);
            max = Math.max(max, data[index].a);
        }
        if (min > max) {
            return;
        }
        const leftAxis = chartView.leftAxis;
        const padding = Math.max(10, (max - min) * 0.1);
        leftAxis.axisMinimum = min - padding;
        leftAxis.axisMaximum = max + padding;
        leftAxis.forcedInterval = Math.max(10, Math.round((max - min) / leftAxis.labelCount / 10) * 10);
        setElevationLimitLines(leftAxis, min, max);
        // the labels are made again, which the next draw may not do (it skips it after a highlight is set or cleared), then the
        // mapping of the elevations to the screen, which is made from the axis' range, and only when the offsets are
        chartView.leftAxisRenderer.computeAxis(leftAxis.axisMinimum, leftAxis.axisMaximum, leftAxis.inverted);
        chartView.calculateOffsets();
        chartView.invalidate();
    }
    /** The whole route's height range again. */
    function resetHeight() {
        const leftAxis = chart?.nativeView?.leftAxis;
        if (leftAxis) {
            leftAxis.resetAxisMinimum();
            leftAxis.resetAxisMaximum();
            leftAxis.forcedInterval = wholeInterval;
            item?.profile && setElevationLimitLines(leftAxis, item.profile.min[1], item.profile.max[1]);
            // releasing the limits leaves the stretch's values in the axis until it is calculated again, which this does
            chart.nativeView.notifyDataSetChanged();
            chart.nativeView.invalidate();
        }
    }

    /**
     * The card's stretch: the chart is zoomed to it, along the distance, and `null` is the whole route again. The height range is
     * the stretch's: a climb is read by its shape.
     */
    function zoomToRange(range: { fromIndex: number; toIndex: number }) {
        const chartView = chart?.nativeView;
        const data = item?.profile?.data;
        if (!chartView || !data?.length) {
            return;
        }
        chartView.fitScreen();
        if (!range) {
            resetHeight();
            return;
        }
        const from = Math.max(Math.min(range.fromIndex, data.length - 1), 0);
        const to = Math.max(Math.min(range.toIndex, data.length - 1), from);
        const stretch = data[to].d - data[from].d;
        const scaleX = stretch > 0 ? (data[data.length - 1].d - data[0].d) / stretch : 1;
        chartView.zoomAndCenter(Math.max(1, scaleX), 1, (data[from].d + data[to].d) / 2, 0, AxisDependency.LEFT);
        setHeight(from, to);
    }

    $: {
        try {
            if (chart) {
                updateChartData(item);
            }
        } catch (err) {
            console.error('updateChartData', !!err, err, err.stack);
            showError(err);
        }
    }
    // a prop that is an array counts as changed whenever its parent updates: the chart is rebuilt for what really differs
    let builtFill = fill;
    let builtGrades = showProfileGrades;
    let builtAscents = showAscents;
    let builtFade = fade;
    $: if (chart?.nativeView?.data && (fill !== builtFill || showProfileGrades !== builtGrades || showAscents !== builtAscents || fade !== builtFade)) {
        builtFade = fade;
        builtFill = fill;
        builtGrades = showProfileGrades;
        builtAscents = showAscents;
        updateChartData(item);
    }
    // the stops the fill was last coloured with, which e-ink draws as shades and hatching instead, and the shade of each: from the grade
    // of its stretch, the chart having the colours it may turn into something else
    let fillStops: ProfileFillStop[] = null;
    let fillShades: string[] = [];
    /**
     * On e-ink the fill is not coloured: the colours of the grades are greys that look alike. A grade is a shade of black, the more the
     * steeper, and a surface or a road has its own shades. Clipped to the area under the curve.
     */
    function drawEInkFill(canvas: Canvas, set: LineDataSet, spline: Path, trans: Transformer, min: number, max: number, superMethod: () => void) {
        const data = item?.profile?.data;
        if (!fillStops?.length || !data?.length) {
            superMethod();
            return;
        }
        const { contentBottom, contentLeft, contentRight, contentTop } = chart.nativeView.viewPortHandler;
        // what the renderer hands over is the curve alone, in values rather than pixels: the area under it is closed down to the fill's
        // line the way the renderer does it, then made pixels
        const area = new Path();
        area.addPath(spline);
        const fillMin = set.fillFormatter.getFillLinePosition(set, chart.nativeView);
        area.lineTo(max, fillMin);
        area.lineTo(min, fillMin);
        area.close();
        trans.pathValueToPixel(area);
        canvas.save();
        canvas.clipPath(area);
        fillStops.forEach((stop, index) => {
            const left = Math.max(contentLeft, trans.getPixelForValues(data[stop.d].d, 0).x);
            const right = Math.min(contentRight, trans.getPixelForValues(data[fillStops[index + 1]?.d ?? data.length - 1].d, 0).x);
            if (right <= left) {
                return;
            }
            if (fillShades[index]) {
                overlayFillPaint.color = fillShades[index];
                canvas.drawRect(left, contentTop, right, contentBottom, overlayFillPaint);
            }
        });
        canvas.restore();
    }
    // the room under the axis for the clock times, which are drawn with the overlay
    const CLOCK_ROOM = 13;
    /** the room under the widget's plot for the marks and the "now" under the rider */
    const MINI_FOOT_ROOM = 16;
    /** the room left of the plot for the elevations of the axis, which the lines of the plot write: the widest of the route's */
    const AXIS_LABEL_GAP = 6;
    function axisRoom() {
        const profile = item?.profile;
        if (!profile?.min) {
            return 0;
        }
        axisLabelPaint.textSize = AXIS_TEXT_SIZE * $fontScale;
        return Math.max(...axisElevations(profile.min[1], profile.max[1]).map((elevation) => axisLabelPaint.measureText(axisNumber(elevation)))) + AXIS_LABEL_GAP;
    }
    // a number, so that a new array of the same brackets does not lay the chart out again
    $: overlayRoom = brackets.length ? OVERLAY_ROOM : OVERLAY_ROOM_NO_BRACKETS;
    $: if (chart?.nativeView && inCard && !mini && item) {
        chart.nativeView.setExtraOffsets(axisRoom(), overlayRoom, 10, clockAt ? CLOCK_ROOM * $fontScale : 0);
        // the labels are worded when the axis is computed: a new clock needs them again
        chart.nativeView.notifyDataSetChanged();
        chart.nativeView.calculateOffsets(true);
        chart.nativeView.invalidate();
    }
    // the overlay is read as it is drawn: a new lens or new marks need a redraw, not a rebuilt chart
    $: if (chart?.nativeView && (brackets || marks || overlay || clockAt)) {
        chart.nativeView.invalidate();
    }
    let onChartDataUpdateCallbacks = [];

    let highlightNString;
    function onChartPanOrZoom(event) {
        try {
            const chart = event.object as LineChart;
            const xAxisRender = chart.xAxisRenderer;
            const { max, min } = xAxisRender.getCurrentMinMax();
            const dataSet = chart.data.getDataSetByIndex(0);
            dataSet.ignoreFiltered = true;
            const minX = dataSet.getEntryIndexForXValue(min, NaN, Rounding.CLOSEST);
            const maxX = dataSet.getEntryIndexForXValue(max, NaN, Rounding.CLOSEST);
            dataSet.ignoreFiltered = false;
            if (inCard) {
                // the height follows the stretch in view, the whole route's once it is whole again
                if (chart.isFullyZoomedOut()) {
                    resetHeight();
                } else {
                    setHeight(minX, maxX);
                }
            }
            // the route page's chart has no main map to move: the hero follows the focus
            if (!besideMap) {
                return;
            }
            const positions = (item.geometry?.['coordinates'] as any[]).slice(minX, maxX + 1);
            const region = getBounds(positions);
            // `[min, max]`, which is what the facade's bounds are everywhere
            mapContext
                .getMap()
                .camera()
                .fitBounds(
                    [
                        [region.minLng, region.minLat],
                        [region.maxLng, region.maxLat]
                    ],
                    { integerZoom: true }
                );
        } catch (error) {
            console.error(error, error.stack);
        }
    }
    // a highlight that follows another this closely is a finger being dragged along the chart, not a tap
    const SCRUB_GAP = 150;
    let lastHighlightAt = 0;
    // the route whose bubble was put away: its position updates do not bring the bubble back
    let dismissedFor: Item = null;
    async function onChartHighlight(event: HighlightEventData) {
        // DEV_LOG && console.log('onChartHighlight', event.highlight);
        if (!item) {
            return;
        }
        const now = Date.now();
        const scrubbing = now - lastHighlightAt < SCRUB_GAP;
        lastHighlightAt = now;
        const { xTouchPx, yTouchPx } = event.highlight;
        if (!scrubbing && bubbleBounds && xTouchPx >= bubbleBounds.left && xTouchPx <= bubbleBounds.right && yTouchPx >= bubbleBounds.top && yTouchPx <= bubbleBounds.bottom) {
            // a tap on the bubble puts it away, the cursor with it
            dismissedFor = item;
            clearHighlight();
            return;
        }
        // a tap, or a finger, on the chart is the user's own: the bubble is theirs to open again
        dismissedFor = null;
        const markIndex = scrubbing ? -1 : markAt(event.highlight);
        if (markIndex >= 0) {
            // a tap on a mark picks the mark, not a point of the route
            clearHighlight();
            dispatch('mark', { index: markIndex });
            return;
        }
        const shouldSelectItem = event.highlight.hasOwnProperty('xPx');
        // const shouldSelectItem = true;
        const entryIndex = event.highlight.entryIndex;
        const positions = item.geometry?.['coordinates'];
        const actualIndex = Math.max(0, Math.min(entryIndex, positions.length - 1));
        const position = positions[actualIndex];
        // DEV_LOG && console.log('onChartHighlight', entryIndex, position, shouldSelectItem);

        if (position) {
            if (event.highlight) {
                dispatch('highlight', { lat: position[1], lon: position[0], highlight: event.highlight });
            }
            if (shouldSelectItem && besideMap) {
                mapContext.selectItem({
                    item: { geometry: { type: 'Point', coordinates: position } },
                    isFeatureInteresting: true,
                    setSelected: false,
                    peek: false,
                    zoomDuration: 100,
                    preventZoom: false
                });
            }
        }
        // if (DEV_LOG) {
        //     try {
        //         const points = [{ lat: position[1], lon: position[0] }];
        //         if (actualIndex < positions.length - 1) {
        //             points.push({ lat: positions[actualIndex + 1][1], lon: positions[actualIndex + 1][0] });
        //         } else {
        //             points.unshift({ lat: positions[actualIndex - 1][1], lon: positions[actualIndex - 1][0] });
        //         }

        //         const projection = mapContext.getProjection();
        //         packageService
        //             .getStats({
        //                 projection,
        //                 points,
        //                 profile: item.properties.route.type,
        //                 attributes: ['edge.surface', 'edge.road_class', 'edge.sac_scale', 'edge.use'],
        //                 shape_match: 'edge_walk'
        //             })
        //             .then((edges) => console.log('edges', edges));
        //     } catch (error) {
        //         console.error(error, error.stack);
        //     }
        // }
    }

    let chartInitialized = false;

    onThemeChanged(() => {
        if (!chart) {
            return;
        }
        const chartView = chart.nativeView;

        const leftAxis = chartView.leftAxis;
        leftAxis.textColor = axisTextColor;
        leftAxis.gridColor = colorOutlineVariant;
        const xAxis = chartView.xAxis;
        xAxis.textColor = axisTextColor;
        xAxis.gridColor = colorOutlineVariant;
        const dataSet = chartView.data?.getDataSetByIndex(0);
        if (dataSet) {
            dataSet.valueTextColor = colorOnSurface;
        }
    });
    export function hilghlightPathIndex(
        params: { onPathIndex: number; remainingDistance: number; remainingDistanceToStep: number; remainingTime: number; dplus?: number; dmin?: number },
        highlight?: Highlight<Entry>,
        sendEvent = true,
        // false: the cursor moves, its card does not open (a route just selected)
        card = true
    ) {
        if (!chart) {
            return;
        }
        if (!item) {
            onChartDataUpdateCallbacks.push(() => {
                hilghlightPathIndex(params, highlight, sendEvent, card);
            });
            return;
        }
        const nChart = chart?.nativeView;
        // DEV_LOG && console.log('hilghlightPathIndex', !!item, JSON.stringify(params), JSON.stringify(highlight), nChart);
        const onPathIndex = params.onPathIndex;
        if (onPathIndex === -1) {
            bubble = null;
            bubbleBounds = null;
            dispatch('cursor', null);
            if (nChart) {
                nChart.highlight(null);
            }
            // the widget is a second chart on the same route: letting it emit too would fight the
            // item sheet's own live data
            !mini &&
                mapContext.mapModule('items').notify({
                    eventName: 'user_onroute_data',
                    item
                });
        } else {
            const itemData = highlight?.entry || item?.profile?.data?.[onPathIndex];

            if (itemData) {
                const spans = [
                    {
                        fontFamily: $fonts.mdi,
                        color: colorPrimary,
                        text: 'mdi-arrow-expand-right'
                    },
                    {
                        text: formatDistance(params.remainingDistance) + '  '
                    },
                    {
                        fontFamily: $fonts.mdi,
                        color: colorPrimary,
                        text: 'mdi-triangle-outline'
                    },
                    {
                        text: (itemData.a || 0).toFixed() + 'm' + '  '
                    },
                    {
                        fontFamily: $fonts.mdi,
                        color: colorPrimary,
                        text: 'mdi-angle-acute'
                    },
                    {
                        // one decimal, and the section colour, so this agrees with the fill under it
                        color: gradeColor(itemData.g || 0),
                        text: (itemData.g || 0).toFixed(1) + '% '
                    }
                ];
                if (!isNaN(itemData.dp) && params.dplus - itemData.dp > 0) {
                    spans.push(
                        {
                            fontFamily: $fonts.mdi,
                            color: colorPrimary,
                            text: 'mdi-arrow-top-right'
                        },
                        {
                            text: convertElevation(params.dplus - itemData.dp) + ' '
                        }
                    );
                }
                if (!isNaN(itemData.dm) && Math.abs(params.dmin - itemData.dm) > 0) {
                    spans.push(
                        {
                            fontFamily: $fonts.mdi,
                            color: colorPrimary,
                            text: 'mdi-arrow-bottom-right'
                        },
                        {
                            text: convertElevation(-(params.dmin - itemData.dm)) + ' '
                        }
                    );
                }
                if (!isNaN(params.remainingTime)) {
                    spans.unshift(
                        {
                            fontFamily: $fonts.mdi,
                            color: colorPrimary,
                            text: 'mdi-timer-outline'
                        },
                        {
                            text: convertDurationSeconds(params.remainingTime) + '  '
                        }
                    );
                }
                highlightNString = createNativeAttributedString({
                    spans
                });
                if (inCard && card && dismissedFor !== item) {
                    buildBubble(onPathIndex, { d: itemData.d, a: itemData.a, g: itemData.g });
                } else {
                    bubble = null;
                }
                dispatch('cursor', { index: onPathIndex, entry: { d: itemData.d, a: itemData.a, g: itemData.g }, ...params });
                !mini &&
                    mapContext.mapModule('items').notify({
                        eventName: 'user_onroute_data',
                        item,
                        itemData,
                        ...params
                    });
            } else {
                !mini &&
                    mapContext.mapModule('items').notify({
                        eventName: 'user_onroute_data',
                        item,
                        ...params
                    });
            }
            if (highlight) {
                // the card built above is drawn now, whether or not the chart has already drawn this highlight
                nChart?.invalidate();
                return;
            }
            function highlightFunc() {
                if (!item) {
                    return;
                }
                const nChart = chart?.nativeView;
                const profile = item.profile;
                const profileData = profile?.data;
                if (profileData) {
                    const dataSet = nChart.data.getDataSetByIndex(0);
                    dataSet.ignoreFiltered = true;
                    const entry = profileData[onPathIndex];
                    dataSet.ignoreFiltered = false;
                    // DEV_LOG && console.log('highlight', onPathIndex, sendEvent, entry.d, JSON.stringify(entry));
                    const highlight = {
                        dataSetIndex: 0,
                        entryIndex: onPathIndex,
                        entry
                    };
                    nChart.highlightValues([highlight]);
                    if (sendEvent) {
                        onChartHighlight({ eventName: 'highlight', highlight, object: nChart } as any);
                    }
                }
            }
            if (nChart && nChart.data) {
                highlightFunc();
            } else {
                DEV_LOG && console.log('stacking highlight');
                onChartDataUpdateCallbacks.push(highlightFunc);
            }
        }
    }

    export function updateChartData(it = item) {
        if (!chart || !it) {
            return;
        }
        const chartView = chart.nativeView;
        const sets = [];
        const profile = it.profile;
        const profileData = profile?.data;
        const leftAxis = chartView.leftAxis;
        let xinterval;
        if (profileData) {
            const xAxis = chartView.xAxis;
            if (!chartInitialized) {
                chartInitialized = true;
                // the navigation bar owns the drag here, and there is no room for labels anyway. The
                // axes stay enabled and are only made invisible: calcMinMax skips a disabled axis, and
                // the y transformer is built from the range it computes, so disabling draws nothing
                chartView.highlightPerDragEnabled = !mini;
                chartView.highlightPerTapEnabled = !mini;
                chartView.scaleXEnabled = !mini;
                // the card's chart is zoomed along the distance only: its height follows the stretch in view, see `fitHeight`.
                // The chart pans only if both axes can drag, but with no zoom of its own on the height there is nothing to drag on it
                chartView.scaleYEnabled = !mini && !inCard;
                chartView.doubleTapToZoomEnabled = !mini;
                chartView.dragEnabled = !mini;
                chartView.clipHighlightToContent = false;
                // the card's chart is zoomed to a stretch: a finger pans it there, and scrubs it when it is whole
                chartView.zoomedPanWith2Pointers = !mini && !inCard;
                chartView.clipDataToContent = true;

                chartView.minOffset = 0;
                // the mini chart sits under the widget's own title line, so it needs little headroom, and just the room for the marks under it
                // with the readout above, the highlight needs no room of its own
                chartView.setExtraOffsets(0, mini ? 6 : inCard ? OVERLAY_ROOM : 24, mini ? 4 : 10, mini ? MINI_FOOT_ROOM : inCard ? 0 : 10);
                if (mini) {
                    chartView.legend.enabled = false;
                    [leftAxis, xAxis].forEach((axis) => {
                        axis.drawLabels = false;
                        axis.drawGridLines = false;
                        axis.drawAxisLine = false;
                    });
                }
                leftAxis.textColor = axisTextColor;
                leftAxis.drawZeroLine = true;
                leftAxis.gridColor = new Color(colorOutlineVariant).setAlpha(70).hex;
                leftAxis.gridDashPathEffect = new DashPathEffect([6, 3], 0);
                if (inCard) {
                    // the elevations of the axis are limit lines, dotted and written by the renderer below: see `setElevationLimitLines`
                    leftAxis.drawLabels = false;
                    leftAxis.drawGridLines = false;
                    leftAxis.drawAxisLine = false;
                }
                leftAxis.ensureLastLabel = true;
                leftAxis.drawLimitLinesBehindData = false;
                // the plates lie on the plot's edges: they would be cut at them
                leftAxis.clipLimitLinesToContent = false;
                // under the highlight, so its distance badge covers the axis labels, not the reverse
                leftAxis.drawLabelsBehindData = true;
                leftAxis.customRenderer = {
                    drawLimitLine(c: Canvas, axis, limitLine, rect, y: number, paint: Paint) {
                        if (limitLine instanceof OverlayLimitLine) {
                            drawOverlay(c);
                            return;
                        }
                        // a zoomed chart shows a stretch of the route: its extremes may be out of view
                        if (limitLine instanceof ElevationLimitLine && (y < rect.top - 1 || y > rect.bottom + 1)) {
                            return;
                        }
                        c.drawLine(rect.left, y, rect.right, y, paint);
                        if (limitLine instanceof ElevationLimitLine) {
                            axisLabelPaint.textSize = AXIS_TEXT_SIZE * $fontScale;
                            axisLabelPaint.color = axisTextColor;
                            const metrics = axisLabelPaint.getFontMetrics();
                            c.drawText(limitLine.elevationLabel, rect.left - AXIS_LABEL_GAP, y - (metrics.ascent + metrics.descent) / 2, axisLabelPaint);
                        }
                    }
                };

                xAxis.position = XAxisPosition.BOTTOM;
                xAxis.labelTextAlign = Align.CENTER;
                xAxis.ensureLastLabel = true;
                xAxis.textColor = axisTextColor;
                xAxis.drawGridLines = false;
                xAxis.drawMarkTicks = true;
                xAxis.drawLimitLinesBehindData = false;
                xAxis.drawLabelsBehindData = true;
                xAxis.valueFormatter = {
                    // the clock time of a distance is the second line of its label: the axis draws it, see `customRenderer`
                    getAxisLabel: (value) => (clockAt ? `${formatDistance(value)}\n${clockAt(value)}` : formatDistance(value))
                };
                xAxis.customRenderer = {
                    // the first line as the axis draws it, the clock time under it in a lighter ink
                    drawLabel(c: Canvas, _axis: unknown, label: string, labelX: number, labelY: number, paint: Paint) {
                        const [distanceLine, clockLine] = label.split('\n');
                        const metrics = paint.getFontMetrics();
                        const lineHeight = metrics.descent - metrics.ascent;
                        // half a pixel lower, clear of the marks under the plot
                        const baseline = labelY - metrics.ascent + 0.5;
                        c.drawText(distanceLine, labelX, baseline, paint);
                        if (clockLine) {
                            const color = paint.getColor();
                            paint.setColor(isEInk ? color : colorOnSurfaceVariant2);
                            c.drawText(clockLine, labelX, baseline + lineHeight, paint);
                            paint.setColor(color);
                        }
                    }
                };

                chartView.customRenderer = {
                    drawHighlight(c: Canvas, h: Highlight<Entry>, set: LineDataSet, paint: Paint) {
                        const x = h.drawX;
                        if (mini) {
                            // a dot riding the profile reads as "you are here"; the full height line
                            // cuts a widget sized chart in two and leaves nothing readable
                            c.drawCircle(x, h.drawY, 4, highlightPaint);
                            return;
                        }
                        if (highlightNString && !inCard) {
                            const staticLayout = new StaticLayout(highlightNString, nstringPaint, c.getWidth(), LayoutAlignment.ALIGN_NORMAL, 1, 0, true);
                            c.save();
                            c.translate(10, 0);
                            staticLayout.draw(c);
                            c.restore();
                        }
                        if (inCard) {
                            // drawn with the overlay, over the brackets and the markers: see `drawCursor`
                            cursorX = x;
                            cursorY = h.drawY;
                            cursorShown = true;
                            return;
                        }
                        c.drawLine(x, 20, x, c.getHeight(), highlightPaint);
                        c.drawCircle(x, 20, 4, highlightPaint);
                        c.drawText(formatDistance(h.entry['d']), x + 6, 23, highlightPaint);
                    },
                    drawFill(c: Canvas, set: LineDataSet, spline: Path, trans: Transformer, min: number, max: number, superMethod: () => void) {
                        if (greys && !mini) {
                            drawEInkFill(c, set, spline, trans, min, max, superMethod);
                        } else {
                            superMethod();
                        }
                    }
                };
            } else {
                chartView.highlightValues(null);
                chartView.resetZoom();
                dispatch('cursor', null);
            }
            const deltaA = profile.max[1] - profile.min[1];
            // the card's plot runs from the route's lowest point to its highest, as the design draws it
            const spaceMin = inCard ? 0 : 100;
            let spaceMax = 0;
            const chartElevationMinRange = ApplicationSettings.getNumber('chart_elevation_min_range', 250);
            if (deltaA < chartElevationMinRange) {
                //   const space = (chartElevationMinRange - deltaA) / 2;
                //    spaceMin += space;
                spaceMax += chartElevationMinRange - deltaA;
            }
            const labelCount = inCard ? 3 : 5;
            const step = Math.max(chartElevationMinRange, deltaA) / labelCount < 100 ? 50 : 100;
            const interval = Math.round(Math.max(chartElevationMinRange, deltaA) / labelCount / step) * step;
            leftAxis.forcedInterval = interval;
            wholeInterval = interval;
            leftAxis.labelCount = labelCount;
            leftAxis.spaceMin = spaceMin;
            leftAxis.spaceMax = spaceMax;
            leftAxis.textSize = (inCard ? 10 : 9) * $fontScale;

            const totalDistance = it.route.totalDistance;
            const xLabelCount = inCard ? X_LABEL_COUNT : 6;
            xinterval = closestUpper(xintervals, totalDistance / xLabelCount / 1000) * 1000;
            xAxis.forcedInterval = xinterval;
            xAxis.labelCount = xLabelCount;
            xAxis.textSize = (inCard ? 10 : 9) * $fontScale;
            xAxis.clipLimitLinesToContent = false;
            const chartData = chartView.data;
            let set: LineDataSet;
            // thicker in the card and the widget: the same hairline that reads fine on a full chart nearly disappears
            // at a glance on a card the height of a line of text
            const lineWidth = mini || inCard ? 2 : 1;
            // the curve is the ink of an e-ink screen: the light blue is a colour there
            const lineColor = greys ? colorOnSurface : '#60B3FC';
            function updateSetColors() {
                const chosen: ProfileFillStop[] = fill ?? (showProfileGrades ? profile.colors : null);
                // one stop is a route all of one kind: the colouring takes two to run between, so it is given its end
                const stops = chosen?.length === 1 ? [chosen[0], { ...chosen[0], d: profileData.length - 1 }] : chosen;
                fillStops = stops;
                fillShades = (stops ?? []).map((stop, index) => {
                    const end = stops[index + 1]?.d ?? profileData.length - 1;
                    let grades = 0;
                    for (let point = stop.d; point <= end; point++) {
                        grades += profileData[point].g ?? 0;
                    }
                    // a lens that has its own colours has its own shades: the grade's is for what it did not say
                    const shade = stop.shade ?? gradeShades[gradeBucketIndex(grades / (end - stop.d + 1))] ?? 0;
                    return shade > 0 ? new Color('#000000').setAlpha(shade).hex : '';
                });
                if (stops && stops.length > 1) {
                    set.lineWidth = lineWidth;
                    // TODO(cleanup): the cast is carried over; type the stops for the colors setter instead
                    set.colors = stops as any;
                    // the grade buckets only mean something if they can be told apart, and the chart's
                    // default fill alpha washes them out. Eink keeps that default: there the fill is a
                    // grey wedge behind the curve, and darkening it buries the line in it
                    set.fillAlpha = greys ? DEFAULT_FILL_ALPHA : Math.round((fill ? LENS_FILL_ALPHA : GRADE_FILL_ALPHA) * (fade ? FADED_FILL_SHARE : 1));
                } else {
                    set.lineWidth = lineWidth;
                    set.resetColors();
                    set.color = lineColor;
                    set.fillAlpha = DEFAULT_FILL_ALPHA;
                }
            }
            if (!chartData) {
                set = new LineDataSet(profileData, 'a', 'd', 'a');
                set.maxFilterNumber = ApplicationSettings.getNumber('chart_max_filter', 50);
                set.useColorsForFill = true;
                // the line takes the colour of its section as the fill does, but on e-ink, where it is the ink
                set.useColorsForLine = !greys;
                set.fillFormatter = {
                    getFillLinePosition(dataSet: LineDataSet, dataProvider) {
                        return dataProvider.yChartMin;
                    }
                };
                // set.valueFormatter=({
                //     getFormattedValue(value: number, entry: Entry, index, count, dataSetIndex: any, viewPortHandler: any) {
                //         if (index === 0 || index === count - 1 || value === profile.max[1] || value === profile.min[1]) {
                //             return convertElevation(value);
                //         }
                //     }
                // } as any);
                set.drawFilledEnabled = filled;
                set.color = lineColor;
                set.lineWidth = 1;
                set.fillColor = '#60B3FC80';
                set.mode = Mode.CUBIC_BEZIER;
                updateSetColors();
                sets.push(set);
                const lineData = new LineData(sets);
                chartView.data = lineData;
            } else {
                clearHighlight();
                set = chartData.getDataSetByIndex(0);
                updateSetColors();
                set.values = profileData;
                set.notifyDataSetChanged();
                chartData.notifyDataChanged();
                chartView.notifyDataSetChanged();
            }

            if (mini) {
                // limit lines, ascent callouts and waypoint pins all carry labels that have nowhere to
                // go at this size, so the widget stops here: but for the marks, which the overlay draws
                leftAxis.removeAllLimitLines();
                leftAxis.addLimitLine(new OverlayLimitLine(profile.max[1]));
                set.drawFilledEnabled = filled;
                applyRange(range);
                onChartDataUpdateCallbacks.forEach((c) => c());
                onChartDataUpdateCallbacks = [];
                return;
            }

            setElevationLimitLines(leftAxis, profile.min[1], profile.max[1]);
            // the summits and the stops of the route are drawn with the overlay
            xAxis.removeAllLimitLines();

            // a rebuilt chart is the whole route again: its stretch is zoomed to over it
            if (range) {
                zoomToRange(range);
            } else if (inCard) {
                resetHeight();
            }
            onChartDataUpdateCallbacks.forEach((c) => c());
            onChartDataUpdateCallbacks = [];
        }
    }
</script>

<gridlayout {...$$restProps}>
    <linechart
        bind:this={chart}
        doubleTapGestureOptions={{
            maxDelayMs: 100
        }}
        hardwareAccelerated={__ANDROID__ && SDK_VERSION >= 28}
        panGestureOptions={{
            minDist: 20,
            failOffsetYStart: -20,
            failOffsetYEnd: 20
        }}
        on:highlight={onChartHighlight}
        on:zoom={onChartPanOrZoom}
        on:pan={onChartPanOrZoom} />
</gridlayout>
