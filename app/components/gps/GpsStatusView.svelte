<script context="module" lang="ts">
    import { Utils } from '@nativescript/core';
    import { colors } from '~/variables';

    const density = Utils.layout.getDisplayDensity();
    const snrScale = 0.2;
    const gridStrokeWidth = 2;

    const activePaint = new Paint();
    activePaint.setStyle(Style.FILL);

    const inactivePaint = new Paint();
    inactivePaint.setStyle(Style.FILL);

    const northPaint = new Paint();
    northPaint.setStyle(Style.FILL);

    const labelPaint = new Paint();
    labelPaint.setStyle(Style.FILL);
    labelPaint.setTextAlign(Align.CENTER);

    const gridPaint = new Paint();
    gridPaint.setStyle(Style.STROKE);
    const gridPaintStrong = new Paint(gridPaint);
    gridPaintStrong.setStrokeWidth(gridStrokeWidth);

    const fontMetrics = labelPaint.getFontMetrics();
    const MAX_NMEA_ID = 336;

    // ascent is negative, so descent - ascent is the full text height (not getTextSize)
    const textHeight = Math.ceil(fontMetrics.descent - fontMetrics.ascent);

    // rough approximation of two rows of small text plus a row of medium text
    const preferredHeight = ((2 * labelPaint.getTextSize() + 18) * textHeight) / labelPaint.getTextSize();

    const northArrow = new Path();

    // labelPaint.setColor(get(textColor));
</script>

<script lang="ts">
    import { Align, Canvas, CanvasView, Paint, Path, Style } from '@nativescript-community/ui-canvas';
    import { onDestroy, onMount } from 'svelte';
    import { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { get } from 'svelte/store';
    import { listenForGpsStatus, stopListenForGpsStatus } from '~/handlers/GeoHandler';
    import { getMapContext } from '~/mapModules/MapModule';
    import { watchingLocation } from '~/stores/mapStore';
    import { TO_RAD } from '~/utils/geo';
    import { lc } from '~/helpers/locale';
    import { isEInk } from '~/helpers/theme';
    import CompassDialView from '../compass/CompassDialView.svelte';
    import PanelHeader from '../common/PanelHeader.svelte';
    let { colorError, colorOnSurface, colorOutlineVariant, colorPrimary } = $colors;
    $: ({ colorError, colorHairline, colorOnSurface, colorOnSurfaceVariant, colorOutlineSoft, colorOutlineVariant, colorPrimary, colorSurfaceContainer, colorSurfaceContainerHighest } = $colors);

    // the design's hairlines, muted labels; satellites in the fix in the accent, the others grey
    $: gridPaint.setColor(isEInk ? colorOnSurface : colorHairline);
    $: gridPaintStrong.setColor(isEInk ? colorOnSurface : colorOutlineSoft);
    $: labelPaint.setColor(colorOnSurfaceVariant);
    $: northPaint.setColor(colorError);
    $: activePaint.setColor(isEInk ? colorOnSurface : colorPrimary);
    $: inactivePaint.setColor(isEInk ? '#bbb' : colorOutlineSoft);
    export let height: number = 350;
    let canvas: NativeViewElementNode<CanvasView>;
    let canvas2: NativeViewElementNode<CanvasView>;

    let draw_1_32 = false;
    let draw_33_54 = false;
    let draw_55_64 = false;
    let draw_65_88 = false;
    let draw_89_96 = false;
    let draw_97_192 = false;
    let draw_193_195 = false;
    let draw_196_200 = false;
    let draw_201_235 = false;
    let draw_236_300 = false;
    let draw_301_336 = false;

    let mSats;
    let satsSubtitle: string = null;
    function onSatsChange(sats) {
        mSats = sats;
        satsSubtitle = sats ? lc('satellites_in_use', sats.filter((sat) => sat.usedInFix).length, sats.length) : null;
        if (canvas?.nativeView) {
            canvas.nativeView.invalidate();
            canvas2.nativeView.invalidate();
        }
    }
    let wasWatchingForLocation;
    onMount(async () => {
        try {
            wasWatchingForLocation = get(watchingLocation);
            if (!wasWatchingForLocation) {
                const userLocationModule = getMapContext().mapModule('userLocation');
                await userLocationModule.startWatchLocation();
            }
            listenForGpsStatus(onSatsChange);
        } catch (err) {
            console.error('listenForGpsStatus', err, err['stack']);
        }
    });
    onDestroy(() => {
        try {
            if (!wasWatchingForLocation) {
                const userLocationModule = getMapContext().mapModule('userLocation');
                userLocationModule.stopWatchLocation();
            }
            stopListenForGpsStatus();
        } catch (err) {
            console.error('stopListenForGpsStatus', err, err['stack']);
        }
    });

    function onCanvasDraw({ canvas, center, delta, object, radius }: { canvas: Canvas; object: CanvasView; delta: number; radius: number; center: { x: number; y: number } }) {
        try {
            canvas.translate(center.x, center.y);
            canvas.drawPath(northArrow, northPaint);
            if (mSats) {
                for (let index = 0; index < mSats.length; index++) {
                    drawSat(canvas, radius, mSats[index]);
                }
            }
        } catch (error) {
            console.error(error, error.stack);
        }
    }

    function drawSat(canvas, radius, sat) {
        const r = ((90 - sat.elevation) / 90) * radius;
        const x = r * Math.sin(sat.azimuth * TO_RAD);
        const y = -(r * Math.cos(sat.azimuth * TO_RAD));

        canvas.drawCircle(x, y, sat.snr * snrScale, sat.usedInFix ? activePaint : inactivePaint);
    }

    function refreshGeometries(e) {
        const mW = Utils.layout.toDeviceIndependentPixels(e.object.getMeasuredWidth());
        const mH = Utils.layout.toDeviceIndependentPixels(e.object.getMeasuredHeight());
        const arrowWidth = 2 * density;

        northArrow.reset();
        northArrow.moveTo(-arrowWidth, -mH * 0.27);
        northArrow.lineTo(arrowWidth, -mH * 0.27);
        northArrow.lineTo(0, -mH * 0.405 - gridStrokeWidth * 2);
        northArrow.close();

        labelPaint.setTextSize(mH * 0.045);
    }

    function drawGrid(canvas: Canvas) {
        const w = canvas.getWidth();
        const h = canvas.getHeight();

        canvas.drawLine(gridStrokeWidth / 2, 0, gridStrokeWidth / 2, h - textHeight, gridPaintStrong);

        const numBars = getNumBars();

        if (draw_1_32) drawLabel(canvas, 'GPS', 1, 32, numBars);
        if (draw_33_54) drawLabel(canvas, 'SBAS', 33, 22, numBars);
        if (draw_55_64) drawLabel(canvas, '55-64', 55, 10, numBars);

        // 65–88 is GLONASS, 89–96 is for possible future GLONASS extensions
        if (draw_65_88 && draw_89_96) drawLabel(canvas, 'GLONASS', 65, 32, numBars);
        else if (draw_65_88) drawLabel(canvas, 'GLONASS', 65, 24, numBars);
        else if (draw_89_96) drawLabel(canvas, 'GLONASS', 89, 8, numBars);

        if (draw_97_192) drawLabel(canvas, '97-192', 97, 96, numBars);

        // 193–195 is QZSS, 196–200 is for possible future QZSS extensions
        if (draw_193_195 && draw_196_200) drawLabel(canvas, 'QZSS', 193, 8, numBars);
        else if (draw_193_195) drawLabel(canvas, 'QZSS', 193, 3, numBars);
        else if (draw_196_200) drawLabel(canvas, 'QZSS', 196, 5, numBars);

        if (draw_201_235) drawLabel(canvas, 'Beidou', 201, 35, numBars);

        // 236–300 (currently unused)
        if (draw_236_300) drawLabel(canvas, '236-300', 236, 65, numBars);

        if (draw_301_336) drawLabel(canvas, 'Galileo', 301, 36, numBars);

        for (let nmeaID = 1; nmeaID < MAX_NMEA_ID; nmeaID++) {
            const pos = getGridPos(nmeaID);
            if (pos > 0) {
                const x = gridStrokeWidth / 2 + (pos * (w - gridStrokeWidth)) / numBars;
                let paint;
                switch (nmeaID) {
                    case 32:
                    case 64:
                    case 96:
                    case 192:
                    case 200:
                    case 235:
                    case 300:
                    case 336:
                        paint = gridPaintStrong;
                        break;
                    case 54:
                        if (!draw_55_64) paint = gridPaintStrong;
                        break;
                    case 88:
                        if (!draw_89_96) paint = gridPaintStrong;
                        else paint = gridPaint;
                        break;
                    case 195:
                        if (!draw_196_200) paint = gridPaintStrong;
                        break;
                    default:
                        if (nmeaID % 4 === 0) paint = gridPaint;
                        break;
                }
                if (paint) {
                    canvas.drawLine(x, 0, x, h - textHeight, paint);
                }
            }
        }

        canvas.drawLine(w - gridStrokeWidth / 2, h - textHeight, w - gridStrokeWidth / 2, 0, gridPaintStrong);

        canvas.drawLine(0, h - textHeight - gridStrokeWidth / 2, w, h - textHeight - gridStrokeWidth / 2, gridPaintStrong);
    }

    function drawLabel(canvas: Canvas, label, startBar, rangeBars, numBars) {
        const offsetBars = getGridPos(startBar) - 1;
        const w = canvas.getWidth();
        const h = canvas.getHeight();
        const labelPath = new Path();

        labelPath.reset();
        labelPath.moveTo(gridStrokeWidth + (offsetBars * (w - gridStrokeWidth)) / numBars, h);
        labelPath.rLineTo((rangeBars * (w - gridStrokeWidth)) / numBars - gridStrokeWidth, 0);
        canvas.drawTextOnPath(label, labelPath, 0, -fontMetrics.descent, labelPaint);
    }

    function drawSatHorizontal(canvas: Canvas, w, h, { nmeaID, snr, usedInFix }) {
        const i = getGridPos(nmeaID);

        const x0 = ((i - 1) * (w - gridStrokeWidth)) / getNumBars() + gridStrokeWidth / 2;
        const x1 = (i * (w - gridStrokeWidth)) / getNumBars() - gridStrokeWidth / 2;

        const y0 = h - gridStrokeWidth - textHeight;
        const y1 = y0 * (1 - Math.min(snr, 60) / 60);

        canvas.drawRect(x0, y1, x1, h - textHeight, usedInFix ? activePaint : inactivePaint);
    }

    // 1-based bar position with hidden ranges skipped; -1 if nmeaID is in a hidden range
    function getGridPos(nmeaID) {
        if (nmeaID < 1) return -1;

        let skip = 0;
        if (nmeaID > 32) {
            if (!draw_1_32) skip += 32;
            if (nmeaID > 54) {
                if (!draw_33_54) skip += 22;
                if (nmeaID > 64) {
                    if (!draw_55_64) skip += 10;
                    if (nmeaID > 88) {
                        if (!draw_65_88) skip += 24;
                        if (nmeaID > 96) {
                            if (!draw_89_96) skip += 8;
                            if (nmeaID > 192) {
                                if (!draw_97_192) skip += 96;
                                if (nmeaID > 195) {
                                    if (!draw_193_195) skip += 3;
                                    if (nmeaID > 200) {
                                        if (!draw_196_200) skip += 5;
                                        if (nmeaID > 235) {
                                            if (!draw_201_235) skip += 35;
                                            if (nmeaID > 300) {
                                                if (nmeaID > MAX_NMEA_ID) return -1;
                                                else if (!draw_301_336) return -1;
                                                else if (!draw_236_300) skip += 65;
                                            } else {
                                                // 235 < nmeaID <= 300
                                                if (!draw_236_300) return -1;
                                            }
                                        } else {
                                            // 200 < nmeaID <= 235
                                            if (!draw_201_235) return -1;
                                        }
                                    } else {
                                        // 195 < nmeaID <= 200
                                        if (!draw_196_200) return -1;
                                    }
                                } else {
                                    // 192 < nmeaID <= 195
                                    if (!draw_193_195) return -1;
                                }
                            } else {
                                // 96 < nmeaID <= 192
                                if (!draw_97_192) return -1;
                            }
                        } else {
                            // 88 < nmeaID <= 96
                            if (!draw_89_96) return -1;
                        }
                    } else {
                        // 64 < nmeaID <= 88
                        if (!draw_65_88) return -1;
                    }
                } else {
                    // 54 < nmeaID <= 64
                    if (!draw_55_64) return -1;
                }
            } else {
                // 32 < nmeaID <= 54
                if (!draw_33_54) return -1;
            }
        } else {
            // nmeaID <= 32
            if (!draw_1_32) return -1;
        }

        return nmeaID - skip;
    }

    function getNumBars() {
        return (
            (draw_1_32 ? 32 : 0) +
            (draw_33_54 ? 22 : 0) +
            (draw_55_64 ? 10 : 0) +
            (draw_65_88 ? 24 : 0) +
            (draw_89_96 ? 8 : 0) +
            (draw_97_192 ? 96 : 0) +
            (draw_193_195 ? 3 : 0) +
            (draw_196_200 ? 5 : 0) +
            (draw_201_235 ? 35 : 0) +
            (draw_236_300 ? 65 : 0) +
            (draw_301_336 ? 36 : 0)
        );
    }

    function initializeGrid() {
        if (mSats) {
            for (let index = 0; index < mSats.length; index++) {
                const sat = mSats[index];
                const prn = sat.nmeaID;
                if (prn < 1) {
                    // Log.wtf(TAG, String.format("Got satellite with invalid NMEA ID %d", prn));
                } else if (prn <= 32) {
                    draw_1_32 = true;
                } else if (prn <= 54) {
                    draw_33_54 = true;
                } else if (prn <= 64) {
                    // most likely an extended SBAS range, display the lower range, too
                    draw_33_54 = true;
                    draw_55_64 = true;
                } else if (prn <= 88) {
                    draw_65_88 = true;
                } else if (prn <= 96) {
                    // most likely an extended GLONASS range, display the lower range, too
                    draw_65_88 = true;
                    draw_89_96 = true;
                } else if (prn <= 192) {
                    draw_97_192 = true; // TODO: do we really want to enable this huge 96-sat block?
                    // Log.w(TAG, String.format("Got satellite with NMEA ID %d (from the huge unassigned 97-192 range)", prn));
                } else if (prn <= 195) {
                    draw_193_195 = true;
                } else if (prn <= 200) {
                    // most likely an extended QZSS range, display the lower range, too
                    draw_193_195 = true;
                    draw_196_200 = true;
                } else if (prn <= 235) {
                    draw_201_235 = true;
                } else if (prn <= 300) {
                    draw_236_300 = true; // TODO: same as above, do we really want to enable this?
                } else if (prn <= 336) {
                    draw_301_336 = true;
                } else {
                    // Log.w(TAG, String.format("Got satellite with NMEA ID %d, possibly unsupported system", prn));
                }
            }
        }
        // no valid range: show at least GPS. Extended ranges always come with their base range.
        if (!(draw_1_32 || draw_33_54 || draw_65_88 || draw_97_192 || draw_193_195 || draw_201_235 || draw_236_300 || draw_301_336)) draw_1_32 = true;
    }

    function onCanvasHorizontalDraw({ canvas, object }: { canvas: Canvas; object: CanvasView }) {
        try {
            const mW = canvas.getWidth();
            const mH = canvas.getHeight();
            initializeGrid();

            if (mSats) {
                for (let index = 0; index < mSats.length; index++) {
                    const sat = mSats[index];
                    drawSatHorizontal(canvas, mW, mH, sat);
                }
            }

            // draw the grid on top
            drawGrid(canvas);
        } catch (err) {
            console.error('onCanvas2Draw', err, err.stack);
        }
    }
</script>

<gesturerootview class="bottomsheet" height={height + 64} rows="auto,*,auto">
    <PanelHeader icon="mdi-satellite-variant" subtitle={satsSubtitle} title={lc('satellites_view')} />
    <CompassDialView drawInsideGrid={true} onDraw={onCanvasDraw} row={1} bind:canvas on:layoutChanged={refreshGeometries} />
    <canvasview bind:this={canvas2} height={preferredHeight} row={2} on:draw={onCanvasHorizontalDraw} />
</gesturerootview>
