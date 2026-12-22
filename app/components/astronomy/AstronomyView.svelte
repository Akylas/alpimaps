<script context="module" lang="ts">
    import { MoonIllumination, SunTimes, getMoonIllumination, getMoonPosition, getPosition, getTimes } from 'suncalc';
    import { Align, Canvas, DashPathEffect, Paint, Path, Style } from '@nativescript-community/ui-canvas';
    import { LineChart } from '@nativescript-community/ui-chart/charts';
    import { AxisBase } from '@nativescript-community/ui-chart/components/AxisBase';
    import { LimitLine } from '@nativescript-community/ui-chart/components/LimitLine';
    import { XAxisPosition } from '@nativescript-community/ui-chart/components/XAxis';
    import { AxisDependency } from '@nativescript-community/ui-chart/components/YAxis';
    import { Entry } from '@nativescript-community/ui-chart/data/Entry';
    import { LineData } from '@nativescript-community/ui-chart/data/LineData';
    import { LineDataSet } from '@nativescript-community/ui-chart/data/LineDataSet';
    import { Highlight } from '@nativescript-community/ui-chart/highlight/Highlight';
    import { Utils } from '@nativescript-community/ui-chart/utils/Utils';
    import { Transformer } from '@nativescript-community/ui-chart/utils/Transformer';
    import { Color } from '@nativescript/core';
    import { showError } from '@shared/utils/showError';
    import dayjs, { Dayjs } from 'dayjs';
    import { onDestroy } from 'svelte';
    import { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import type { GeoLocation } from '~/handlers/GeoHandler';
    import { formatDuration } from '~/helpers/formatter';
    import { formatTime, getLocalTime, l, lc } from '~/helpers/locale';
    import { currentRealTheme, isDarkTheme, isEInk, onThemeChanged } from '~/helpers/theme';
    import { packageService } from '~/services/PackageService';
    import { formatCoordinates } from '~/utils/geo';
    import { pickDate } from '~/utils/utils';
    import { colors, fonts, windowInset } from '~/variables';
    import CompassView from '../compass/CompassView.svelte';
    import Button from '~/components/ui/Button.svelte';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import SettingsSheet from '~/components/ui/SettingsSheet.svelte';
    import { sheetListPadding } from '~/components/ui/metrics';
    import { daylightLeftSeconds, daylightSeconds, moonPhaseName, nightRanges } from './astronomy';

    /** The sun and the moon, on the sheet: dark ink on the light sheet, light on the dark one (e-ink: black, the moon dashed). */
    function inks(dark: boolean) {
        return isEInk
            ? { sun: '#000000', moon: '#000000', rise: '#000000', set: '#000000' }
            : dark
              ? { sun: '#ffc83d', moon: '#c7c7cc', rise: '#ffc83d', set: '#ff9f5a' }
              : { sun: '#b8860b', moon: '#8e8e93', rise: '#c8921a', set: '#d9792b' };
    }

    /** the minutes of the chart: 10 by 10, from 0h to 24h */
    const CHART_STEP_MINUTES = 10;
    const CHART_POINTS = (24 * 60) / CHART_STEP_MINUTES;
    /** a label every 6 hours */
    const CHART_LABEL_INTERVAL = (6 * 60) / CHART_STEP_MINUTES;

    const highlightPaint = new Paint();
    highlightPaint.setStrokeWidth(2);
    highlightPaint.setTextAlign(Align.LEFT);
    highlightPaint.setTextSize(11);
    const dotPaint = new Paint();
    const nightPaint = new Paint();
    const hatchPaint = new Paint();
    hatchPaint.setStrokeWidth(1);
    hatchPaint.setStyle(Style.STROKE);

    /** the night of the chart: a see-through band, hatched on e-ink; it is drawn behind the lines */
    class NightLimitLine extends LimitLine {
        constructor() {
            super(0, '');
        }
    }
    const HATCH_SPACING = 6;
</script>

<script lang="ts">
    $: ({ colorOnSurface, colorOnSurfaceVariant } = $colors);
    $: dark = isDarkTheme($currentRealTheme);
    $: ink = inks(dark);

    let chartView: NativeViewElementNode<LineChart>;

    let chartInitialized = false;
    export let location: GeoLocation;
    export let timezone: string = null;
    export let name: string = null;
    export let subtitle: string = null;
    let timezoneOffset: number;

    if (!timezone) {
        // the search runs on a worker, so the name arrives after the first render
        packageService.getTimezone(location)?.then((features) => {
            timezone = (features as any[])?.[0]?.['tzid'];
        });
    }
    function getTimezoneOffset(name: string) {
        if (__ANDROID__) {
            return java.util.TimeZone.getTimeZone(name).getOffset(Date.now()) / 3600000;
        }
        return NSTimeZone.alloc().initWithName(name).secondsFromGMTForDate(new Date()) / 3600;
    }
    $: timezoneOffset = timezone ? getTimezoneOffset(timezone) : undefined;
    export let startTime = getLocalTime();
    let currentTime = startTime;
    let timeInterval;
    if (name) {
        timeInterval = setInterval(() => {
            currentTime = currentTime.add(1, 'm');
        }, 60000);
    }
    onDestroy(() => {
        if (timeInterval) {
            clearInterval(timeInterval);
            timeInterval = null;
        }
    });
    let illumination: MoonIllumination;
    let sunTimes: SunTimes;
    let sunriseEnd: number;
    let sunsetStart: number;
    let sunPoses: any[];
    let moonPoses: any[];
    let nights: [number, number][] = [];

    function paintChart() {
        const chart = chartView?.nativeView;
        if (!chart) {
            return;
        }
        const dataSets = chart.data?.dataSets;
        if (dataSets) {
            // the moon first, the sun over it
            const [moonSet, sunSet] = dataSets;
            moonSet.color = ink.moon;
            moonSet.lineWidth = isEInk ? 1.5 : 2;
            moonSet.dashPathEffect = isEInk ? new DashPathEffect([6, 4], 0) : null;
            sunSet.color = sunSet.fillColor = ink.sun;
            sunSet.lineWidth = 3;
        }
        chart.leftAxis.textColor = chart.xAxis.textColor = colorOnSurfaceVariant;
        chart.leftAxis.gridColor = new Color(colorOnSurfaceVariant).setAlpha(isEInk ? 255 : 90).hex;
        highlightPaint.color = colorOnSurface;
        chart.invalidate();
    }
    // the colours are those of the sheet: a theme change repaints them
    $: if (chartView && (colorOnSurface || colorOnSurfaceVariant || ink)) {
        paintChart();
    }
    onThemeChanged(paintChart);

    function drawNight(canvas: Canvas, chart: LineChart) {
        const { contentBottom, contentLeft, contentRight, contentTop } = chart.viewPortHandler;
        const transformer = chart.getTransformer(AxisDependency.LEFT);
        nightPaint.color = new Color(colorOnSurface).setAlpha(dark ? 40 : 30).hex;
        hatchPaint.color = colorOnSurface;
        nights.forEach(([start, end]) => {
            const left = Math.max(contentLeft, transformer.getPixelForValues(start, 0).x);
            const right = Math.min(contentRight, transformer.getPixelForValues(end, 0).x);
            if (right <= left) {
                return;
            }
            if (isEInk) {
                canvas.save();
                canvas.clipRect(left, contentTop, right, contentBottom);
                const height = contentBottom - contentTop;
                for (let x = left - height; x < right; x += HATCH_SPACING) {
                    canvas.drawLine(x, contentBottom, x + height, contentTop, hatchPaint);
                }
                canvas.restore();
            } else {
                canvas.drawRect(left, contentTop, right, contentBottom, nightPaint);
            }
        });
    }

    function updateChartData() {
        if (!chartView) {
            return;
        }

        const computeStartTime = getLocalTime(startTime.startOf('d').valueOf(), timezoneOffset);
        const chart = chartView.nativeView;
        const sets = [];
        sunPoses = [];
        moonPoses = [];
        for (let index = 0; index <= CHART_POINTS; index++) {
            const date = computeStartTime.add(index * CHART_STEP_MINUTES, 'minutes').toDate();
            sunPoses.push(getPosition(date, location.lat, location.lon));
            moonPoses.push(getMoonPosition(date, location.lat, location.lon));
        }
        nights = nightRanges(sunPoses.map((position) => position.altitude));
        if (!chartInitialized) {
            chartInitialized = true;
            const leftAxis = chart.leftAxis;
            const xAxis = chart.xAxis;
            chart.setExtraOffsets(2, 6, 18, 2);
            chart.minOffset = 0;
            chart.clipDataToContent = false;
            chart.highlightPerTapEnabled = true;
            chart.highlightPerDragEnabled = true;
            chart.customRenderer = {
                // the sun above the horizon only: under it the night band is what is drawn
                drawFill(c: Canvas, dataSet: LineDataSet, spline: Path, trans: Transformer, min: number, max: number, superMethod: () => void) {
                    const { contentLeft, contentRight, contentTop } = chart.viewPortHandler;
                    c.save();
                    c.clipRect(contentLeft, contentTop, contentRight, trans.getPixelForValues(0, 0).y);
                    superMethod();
                    c.restore();
                },
                drawHighlight(c: Canvas, h: Highlight<Entry>, set: LineDataSet, paint: Paint) {
                    const hours = Math.min(Math.floor(h.x / 6), 23);
                    const minutes = (h.x * 10) % 60;
                    startTime = startTime.set('h', hours).set('m', minutes);
                    const { contentBottom, contentTop } = chart.viewPortHandler;
                    c.drawLine(h.drawX, contentTop, h.drawX, contentBottom, highlightPaint);
                    const sunAltitude = sunPoses[Math.round(h.x)]?.altitude;
                    if (sunAltitude !== undefined) {
                        const sunY = chart.getTransformer(AxisDependency.LEFT).getPixelForValues(h.x, sunAltitude).y;
                        dotPaint.setStyle(Style.FILL);
                        dotPaint.color = ink.sun;
                        c.drawCircle(h.drawX, sunY, 6, dotPaint);
                        dotPaint.setStyle(Style.STROKE);
                        dotPaint.setStrokeWidth(2);
                        dotPaint.color = isEInk ? '#ffffff' : dark ? colorOnSurface : '#ffffff';
                        c.drawCircle(h.drawX, sunY, 6, dotPaint);
                    }
                    highlightPaint.setTextAlign(Align.LEFT);
                    let x = h.drawX + 6;
                    const text = formatTime(startTime);
                    const size = Utils.calcTextSize(highlightPaint, text);
                    if (x > c.getWidth() - size.width) {
                        x = h.drawX - 6;
                        highlightPaint.setTextAlign(Align.RIGHT);
                    }
                    c.drawText(text, x, contentTop + 12, highlightPaint);
                }
            };
            leftAxis.axisMinimum = -90;
            leftAxis.axisMaximum = 90;
            leftAxis.labelCount = 3;
            leftAxis.drawAxisLine = false;
            leftAxis.drawGridLines = true;
            leftAxis.gridLineWidth = 1;
            leftAxis.gridDashPathEffect = new DashPathEffect([3, 3], 0);
            leftAxis.drawZeroLine = true;
            leftAxis.zeroLineWidth = 1;
            leftAxis.drawLabels = true;
            leftAxis.textSize = 11;
            leftAxis.valueFormatter = {
                getAxisLabel(value: number) {
                    return `${Math.round(value)}°`;
                }
            };
            // the night is a limit line that draws it: the axis draws those under the data when it is told to
            leftAxis.drawLimitLinesBehindData = true;
            leftAxis.clipLimitLinesToContent = false;
            leftAxis.addLimitLine(new NightLimitLine());
            leftAxis.customRenderer = {
                drawLimitLine(c: Canvas, axis, limitLine) {
                    if (limitLine instanceof NightLimitLine) {
                        drawNight(c, chart);
                    }
                }
            };
            xAxis.position = XAxisPosition.BOTTOM;
            xAxis.axisMinimum = 0;
            xAxis.axisMaximum = CHART_POINTS;
            xAxis.forcedInterval = CHART_LABEL_INTERVAL;
            xAxis.drawAxisLine = false;
            xAxis.drawGridLines = false;
            xAxis.ensureVisible = true;
            xAxis.labelTextAlign = Align.CENTER;
            xAxis.drawLabels = true;
            xAxis.textSize = 11;
            xAxis.valueFormatter = {
                getAxisLabel(value: any, axis: AxisBase) {
                    const time = computeStartTime.add(value * CHART_STEP_MINUTES, 'minutes').valueOf();
                    return formatTime(time, undefined, timezoneOffset);
                }
            };
        }
        const chartData = chart.data;
        if (!chartData) {
            let set = new LineDataSet(sunPoses, 'sun', undefined, 'altitude');
            set.fillFormatter = {
                getFillLinePosition: (dataSet, dataProvider) => 0
            };
            set.drawFilledEnabled = true;
            set.fillAlpha = 70;
            set.drawValuesEnabled = false;
            set.drawCirclesEnabled = false;
            set.highlightEnabled = true;
            sets.push(set);
            set = new LineDataSet(moonPoses, 'moon', undefined, 'altitude');
            set.drawValuesEnabled = false;
            set.drawCirclesEnabled = false;
            sets.unshift(set);

            chart.data = new LineData(sets);
            paintChart();

            const nowMinutes = dayjs(startTime).diff(computeStartTime, 'minutes');
            const h = chart.getHighlightByXValue(nowMinutes / CHART_STEP_MINUTES);
            chart.highlight(h[0]);
        } else {
            chartData.getDataSetByIndex(1).values = sunPoses;
            chartData.getDataSetByIndex(1).notifyDataSetChanged();
            chartData.getDataSetByIndex(0).values = moonPoses;
            chartData.getDataSetByIndex(0).notifyDataSetChanged();
            chartData.notifyDataChanged();
            chart.notifyDataSetChanged();
            chart.invalidate();
        }
    }

    async function selectDate() {
        try {
            const date = await pickDate(startTime);
            if (date && startTime.valueOf() !== date) {
                updateStartTime(getLocalTime(date, timezoneOffset));
            }
        } catch (error) {
            showError(error);
        }
    }

    $: {
        try {
            if (chartView) {
                updateChartData();
            }
        } catch (err) {
            showError(err);
        }
    }

    function updateStartTime(time: Dayjs) {
        startTime = time;
        updateChartData();
    }

    // the timezone can arrive after the first render: the times follow it
    function applyTimezoneOffset() {
        startTime = getLocalTime(startTime.valueOf(), timezoneOffset);
        currentTime = getLocalTime(currentTime.valueOf(), timezoneOffset);
        updateChartData();
    }
    $: if (timezoneOffset !== undefined) {
        applyTimezoneOffset();
    }

    $: {
        try {
            const date = startTime.toDate();
            illumination = getMoonIllumination(date);
            sunTimes = getTimes(date, location.lat, location.lon);
            sunriseEnd = dayjs.utc(sunTimes.sunriseEnd?.valueOf() ?? NaN).valueOf();
            sunsetStart = dayjs.utc(sunTimes.sunsetStart?.valueOf() ?? NaN).valueOf();
        } catch (err) {
            console.error(err, err.stack);
        }
    }

    function duration(seconds: number | null) {
        return seconds === null ? '–' : seconds === 0 ? '0 min' : formatDuration(seconds);
    }
    $: moon = illumination && moonPhaseName(illumination.phase);
    $: moonCaption = moon ? (moon.waxing === null ? `${Math.round(illumination.fraction * 100)} %` : l(moon.waxing ? 'moon_waxing' : 'moon_waning')) : '';
    $: tiles = [
        { id: 'sunrise', icon: 'ph-sun-horizon', color: ink.rise, value: formatTime(sunriseEnd, undefined, timezoneOffset), caption: l('sunrise') },
        { id: 'sunset', icon: 'ph-sun-horizon', color: ink.set, value: formatTime(sunsetStart, undefined, timezoneOffset), caption: l('sunset') },
        { id: 'moon', icon: 'ph-moon', color: colorOnSurface, value: moon ? lc('moon_' + moon.shape) : '', caption: moonCaption }
    ];
    $: figures = [
        { id: 'duration', value: duration(daylightSeconds(sunriseEnd, sunsetStart)), caption: l('daylight_duration') },
        { id: 'left', value: duration(daylightLeftSeconds(startTime.valueOf(), sunriseEnd, sunsetStart)), caption: l('daylight_left') }
    ];
</script>

<!-- the sheet of the design: a header with the place and the time, the day's date, the chart of the sun and the moon, their figures and the dial -->
<SettingsSheet heightRatio={0.64} icon="ph-sun-horizon" subtitle={(name ? subtitle : null) ?? formatCoordinates(location)} title={name || lc('astronomy')} {...$$restProps}>
    <label class="astro-time" slot="headerEnd" text={formatTime(currentTime, 'LT')} />
    <scrollview>
        <stacklayout paddingBottom={sheetListPadding($windowInset.bottom)}>
            <gridlayout class="astro-date" columns="auto,*,auto">
                <RoundButton accessibilityLabel={lc('previous')} icon="ph-caret-left" onTap={() => updateStartTime(startTime.subtract(1, 'd'))} size="bar" tonal={true} />
                <Button
                    col={1}
                    color={colorOnSurface}
                    icon="ph-calendar-blank"
                    iconColor={$colors.colorPrimary}
                    kind="tonal"
                    label={startTime.format('LL')}
                    margin="0 8"
                    onTap={selectDate}
                    horizontalAlignment="stretch"
                />
                <RoundButton accessibilityLabel={lc('next')} col={2} icon="ph-caret-right" onTap={() => updateStartTime(startTime.add(1, 'd'))} size="bar" tonal={true} />
            </gridlayout>

            <gridlayout class="astro-card astro-chart-card" columns="auto,auto,auto,auto,*" rows="auto,150">
                <absolutelayout class="astro-swatch" backgroundColor={ink.sun} />
                <label class="astro-legend" col={1} text={lc('sun')} />
                <absolutelayout class="astro-swatch moon" backgroundColor={ink.moon} col={2} />
                <label class="astro-legend" col={3} text={lc('moon')} />
                <label class="astro-legend astro-legend-end" col={4} text={lc('altitude_over_day')} />
                <linechart bind:this={chartView} colSpan={5} row={1} />
            </gridlayout>

            <gridlayout class="astro-tiles" columns="*,*,*">
                {#each tiles as tile, index (tile.id)}
                    <gridlayout class="astro-card astro-tile" col={index} columns="auto,*">
                        <label class="astro-tile-icon" color={tile.color} fontFamily={$fonts.ph} text={tile.icon} />
                        <stacklayout col={1} verticalAlignment="middle">
                            <label class="astro-tile-value" lineBreak="end" maxLines={1} text={tile.value} />
                            <label class="astro-tile-caption" text={tile.caption} textWrap={true} />
                        </stacklayout>
                    </gridlayout>
                {/each}
            </gridlayout>

            <gridlayout class="astro-dial" columns="auto,*" height={196}>
                <CompassView date={startTime} height={196} {location} updateWithSensor={false} width={150} />
                <gridlayout col={1} rows="*,*">
                    {#each figures as figure, index (figure.id)}
                        <stacklayout class="astro-card astro-figure" row={index} verticalAlignment="stretch">
                            <label class="astro-figure-value" lineBreak="end" maxLines={1} text={figure.value} />
                            <label class="astro-tile-caption" lineBreak="end" maxLines={1} text={figure.caption} />
                        </stacklayout>
                    {/each}
                </gridlayout>
            </gridlayout>
        </stacklayout>
    </scrollview>
</SettingsSheet>
