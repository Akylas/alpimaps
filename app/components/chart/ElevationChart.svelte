<script lang="ts">
    import { packageService } from '~/services/PackageService';
    import { createNativeAttributedString } from '@nativescript-community/text';
    import { Align, Canvas, DashPathEffect, LayoutAlignment, Paint, Path, StaticLayout } from '@nativescript-community/ui-canvas';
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
    import { ApplicationSettings, Color, Utils } from '@nativescript/core';
    import { createEventDispatcher } from '@shared/utils/svelte/ui';
    import { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { formatDistance } from '~/helpers/formatter';
    import { getBounds } from '~/helpers/geolib';
    import { isEInk, onThemeChanged } from '~/helpers/theme';
    import { uiContrastBoost } from '~/stores/appearanceStore';
    import { lensInGreys } from '~/stores/mapStore';
    import { getMapContext } from '~/mapModules/MapModule';
    import type { IItem as Item } from '~/models/Item';
    import type { ProfileBracket, ProfileFillStop, ProfileMark, ProfileOverlay } from '~/routeFeatures/registry';
    import { showError } from '@shared/utils/showError';
    import { colors, fontScale, fonts } from '~/variables';
    import { lc } from '~/helpers/locale';
    import { SDK_VERSION } from '@akylas/nativescript/utils';
    import { distanceInterval, elevationInterval, elevationSpace } from '~/components/chart/axisMarks';
    import { DEFAULT_FILL_ALPHA, boostFillAlpha, bubbleLines, clampStretch, colouredFillAlpha, elevationExtent, fillColouring, highlightSpans, markIndexAt, MARK_HEIGHT } from '~/components/chart/chartLogic';
    import { CursorPainter } from '~/components/chart/cursorPainter';
    import { OverlayLimitLine, axisRoom, distanceAxisLabel, drawAxisLimitLine, drawDistanceLabel, setElevationLimitLines } from '~/components/chart/elevationAxis';
    import { OverlayPainter } from '~/components/chart/overlayPainter';
    let { colorBackground, colorOnSurface, colorOnSurfaceVariant, colorOnSurfaceVariant2, colorOutline, colorOutlineVariant, colorPrimary } = $colors;
    $: ({ colorBackground, colorOnSurface, colorOnSurfaceVariant, colorOnSurfaceVariant2, colorOutline, colorOutlineVariant, colorPrimary } = $colors);
    // the axis labels are the secondary ink, black on e-ink
    $: axisTextColor = isEInk ? colorOnSurface : colorOnSurfaceVariant;
    $: highlightPaint.setColor(axisTextColor);
    $: nstringPaint.setColor(axisTextColor);

    /** whatever distance step gives about four labels */
    const X_LABEL_COUNT = 4;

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

    const highlightPaint = new Paint();
    highlightPaint.setStrokeWidth(1);
    highlightPaint.setTextSize(10);

    const nstringPaint = new Paint();
    nstringPaint.setStrokeWidth(1);
    nstringPaint.setTextSize(12);

    // what the lens lays over the profile: climb brackets over the curve, attention marks in a band under the plot
    const overlayPainter = new OverlayPainter();
    // the cursor, and the bubble that goes with it
    const cursor = new CursorPainter();
    /** the room over the plot for the brackets, the bubble of the cursor and the summits' figures: without brackets, the last two */
    const OVERLAY_ROOM = 45;
    const OVERLAY_ROOM_NO_BRACKETS = 28;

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
        overlayPainter.prepare(ink, $fontScale);
        const plot = { contentBottom, contentLeft, contentRight, contentTop, pixelX, pixelY };
        overlay?.draw(canvas, { contentBottom, contentLeft, contentRight, contentTop, pixelX, pixelY, xTicks: chartView.xAxis.mEntries.slice(0, chartView.xAxis.mEntryCount), fontScale: $fontScale, isEInk: greys, ink: colorOnSurface, background: colorBackground, accent, iconFontFamily: $fonts.mdi });
        overlayPainter.drawBrackets(canvas, brackets, plot, ground);
        const data = item?.profile?.data;
        if (!mini && data?.length) {
            if (showAscents) {
                overlayPainter.drawSummits(canvas, item.profile.ascents ?? [], data, plot, { accent, ground });
            }
            if (showWaypoints) {
                overlayPainter.drawStops(canvas, item.route?.waypoints ?? [], data, plot, { fontScale: $fontScale, ground, ink });
            }
        }
        overlayPainter.drawMarks(canvas, marks, plot, greys, markHeight);
        if (cursor.shown) {
            cursor.draw(canvas, { accent, ground, contentBottom, contentLeft, contentRight, contentTop, fontScale: $fontScale });
        }
        cursor.shown = false;
    }
    /** The attention mark a tap on the bottom edge of the plot, or under it, is on, -1 for none. */
    function markAt(highlight: Highlight<Entry>) {
        const chartView = chart?.nativeView;
        if (!chartView) {
            return -1;
        }
        const { contentBottom, contentTop } = chartView.viewPortHandler;
        return markIndexAt(marks, highlight.x, highlight.yTouchPx, contentTop, contentBottom);
    }

    function buildBubble(index: number, entry: { d: number; a: number; g?: number }) {
        cursor.bubble = bubbleLines(entry, note?.(index));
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
    /** dip: how thick the marks are under the plot, the room under it grows with them */
    export let markHeight = MARK_HEIGHT;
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
        cursor.bubble = null;
        cursor.bubbleBounds = null;
        dispatch('cursor', null);
        // the tiles show what is left from the point: no point, nothing left to show
        !mini && mapContext.mapModule('items').notify({ eventName: 'user_onroute_data', item });
    }

    $: if (chart?.nativeView?.data && range !== undefined) {
        // the widget cuts its axes, the card zooms
        (mini ? applyRange : zoomToRange)(range);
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
            const { from, to } = clampStretch(range, data.length);
            xAxis.axisMinimum = data[from].d;
            xAxis.axisMaximum = data[to].d;
            // the whole route's altitude range would flatten a single climb into a straight line
            const { max, min } = elevationExtent(data, from, to);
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
        const { max, min } = elevationExtent(data, from, to);
        if (min > max) {
            return;
        }
        const leftAxis = chartView.leftAxis;
        const padding = Math.max(10, (max - min) * 0.1);
        leftAxis.axisMinimum = min - padding;
        leftAxis.axisMaximum = max + padding;
        leftAxis.forcedInterval = Math.max(10, Math.round((max - min) / leftAxis.labelCount / 10) * 10);
        setElevationLimitLines(leftAxis, min, max, colorOutline);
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
            item?.profile && setElevationLimitLines(leftAxis, item.profile.min[1], item.profile.max[1], colorOutline);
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
        const { from, to } = clampStretch(range, data.length);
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
    let builtBoost = $uiContrastBoost;
    $: if (chart?.nativeView?.data && (fill !== builtFill || showProfileGrades !== builtGrades || showAscents !== builtAscents || fade !== builtFade || $uiContrastBoost !== builtBoost)) {
        builtFade = fade;
        builtBoost = $uiContrastBoost;
        builtFill = fill;
        builtGrades = showProfileGrades;
        builtAscents = showAscents;
        updateChartData(item);
    }
    // the stops the fill was last coloured with, which e-ink draws as shades and hatching instead, and the shade of each: from the grade
    // of its stretch, the chart having the colours it may turn into something else
    let fillStops: ProfileFillStop[] = null;
    let fillShades: string[] = [];
    // the room under the axis for the clock times, which are drawn with the overlay
    const CLOCK_ROOM = 13;
    /** the room under the widget's plot for the marks and the "now" under the rider */
    const MINI_FOOT_ROOM = 16;
    // a number, so that a new array of the same brackets does not lay the chart out again
    $: overlayRoom = brackets.length ? OVERLAY_ROOM : OVERLAY_ROOM_NO_BRACKETS;
    $: if (chart?.nativeView && inCard && !mini && item) {
        chart.nativeView.setExtraOffsets(axisRoom(item.profile, $fontScale), overlayRoom, 10, clockAt ? CLOCK_ROOM * $fontScale : 0);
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
        const { bubbleBounds } = cursor;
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
            cursor.bubble = null;
            cursor.bubbleBounds = null;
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
                const spans = highlightSpans(itemData, params, { iconFont: $fonts.mdi, iconColor: colorPrimary });
                highlightNString = createNativeAttributedString({
                    spans
                });
                if (inCard && card && dismissedFor !== item) {
                    buildBubble(onPathIndex, { d: itemData.d, a: itemData.a, g: itemData.g });
                } else {
                    cursor.bubble = null;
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
                chartView.setExtraOffsets(0, mini ? 6 : inCard ? OVERLAY_ROOM : 24, mini ? 4 : 10, mini ? Math.max(MINI_FOOT_ROOM, markHeight + 8) : inCard ? 0 : 10);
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
                        drawAxisLimitLine(c, limitLine, rect, y, paint, { fontScale: $fontScale, textColor: axisTextColor });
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
                    getAxisLabel: (value) =>
                        distanceAxisLabel(chart.nativeView, clockAt ? `${formatDistance(value)}\n${clockAt(value)}` : formatDistance(value), value, xAxis.forcedInterval, xAxis.textSize)
                };
                xAxis.customRenderer = {
                    // the first line as the axis draws it, the clock time under it in a lighter ink
                    drawLabel(c: Canvas, _axis: unknown, label: string, labelX: number, labelY: number, paint: Paint) {
                        drawDistanceLabel(c, label, labelX, labelY, paint, colorOnSurfaceVariant2);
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
                            cursor.x = x;
                            cursor.y = h.drawY;
                            cursor.shown = true;
                            return;
                        }
                        c.drawLine(x, 20, x, c.getHeight(), highlightPaint);
                        c.drawCircle(x, 20, 4, highlightPaint);
                        c.drawText(formatDistance(h.entry['d']), x + 6, 23, highlightPaint);
                    },
                    drawFill(c: Canvas, set: LineDataSet, spline: Path, trans: Transformer, min: number, max: number, superMethod: () => void) {
                        if (greys && !mini) {
                            overlayPainter.drawEInkFill(c, chart.nativeView, { data: item?.profile?.data, shades: fillShades, stops: fillStops }, set, spline, trans, min, max, superMethod);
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
            const chartElevationMinRange = ApplicationSettings.getNumber('chart_elevation_min_range', 250);
            const { spaceMin, spaceMax } = elevationSpace(deltaA, chartElevationMinRange, inCard);
            const labelCount = inCard ? 3 : 5;
            const interval = elevationInterval(deltaA, chartElevationMinRange, labelCount);
            leftAxis.forcedInterval = interval;
            wholeInterval = interval;
            leftAxis.labelCount = labelCount;
            leftAxis.spaceMin = spaceMin;
            leftAxis.spaceMax = spaceMax;
            leftAxis.textSize = (inCard ? 10 : 9) * $fontScale;

            const totalDistance = it.route.totalDistance;
            const xLabelCount = inCard ? X_LABEL_COUNT : 6;
            xinterval = distanceInterval(totalDistance, xLabelCount);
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
                const { shades, stops } = fillColouring(fill ?? (showProfileGrades ? profile.colors : null), profileData);
                fillStops = stops;
                fillShades = shades;
                if (stops && stops.length > 1) {
                    set.lineWidth = lineWidth;
                    // TODO(cleanup): the cast is carried over; type the stops for the colors setter instead
                    set.colors = stops as any;
                    set.fillAlpha = colouredFillAlpha(greys, !!fill, fade, $uiContrastBoost);
                } else {
                    set.lineWidth = lineWidth;
                    set.resetColors();
                    set.color = lineColor;
                    set.fillAlpha = greys ? DEFAULT_FILL_ALPHA : boostFillAlpha(DEFAULT_FILL_ALPHA, $uiContrastBoost);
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

            setElevationLimitLines(leftAxis, profile.min[1], profile.max[1], colorOutline);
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
