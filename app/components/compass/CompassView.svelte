<script lang="ts">
    import { estimateMagneticField, startListeningForSensor, stopListeningForSensor } from '@nativescript-community/sensors';
    import { Canvas, CanvasView, Direction, LayoutAlignment, Op, Paint, Path, StaticLayout, Style } from '@nativescript-community/ui-canvas';
    import type { MapPos } from '~/utils/geo';
    import { Utils } from '@nativescript-community/ui-chart/utils/Utils';
    import { SVG } from '@nativescript-community/ui-svg/canvas';
    import { executeOnMainThread } from '@nativescript/core/utils';
    import dayjs, { Dayjs } from 'dayjs';
    import { MoonPosition, Position, getMoonPosition, getPosition } from 'suncalc';
    import { onDestroy, onMount } from 'svelte';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import SmoothCompassBehavior, { wrap } from '~/components/compass/SmoothCompassBehavior';
    import { formatDistance } from '~/helpers/formatter';
    import { currentRealTheme, isDarkTheme, isEInk } from '~/helpers/theme';
    import { getBearing, getDistanceSimple } from '~/helpers/geolib';
    import { lc } from '~/helpers/locale';
    import { formatter } from '~/mapModules/ItemFormatter';
    import { getMapContext } from '~/mapModules/MapModule';
    import { IItem as Item } from '~/models/Item';
    import { packageService } from '~/services/PackageService';
    import { TO_RAD } from '~/utils/geo';
    import { colors, fonts } from '~/variables';
    import CompassDialView from './CompassDialView.svelte';
    import PanelHeader from '../common/PanelHeader.svelte';
    import Pill from '../common/Pill.svelte';
    import { showError } from '@shared/utils/showError';
    $: ({ colorError, colorOnSurface, colorPrimary } = $colors);
    $: dark = isDarkTheme($currentRealTheme);

    let currentHeading: number = 0;
    let lastHeadingTime: number = 0;
    let headingAccuracy: number;
    let listeningForHeading = false;

    export let height: number = 350;
    export let location: MapPos = null;
    export let date: Dayjs = dayjs();
    export let aimingItems: Item[] = [];

    export let updateWithUserLocation = false;
    export let updateWithSensor = true;
    /** Its own sheet: a panel header with the heading, and the sensor toggle as a pill. */
    export let standalone = false;

    let moonBearing: MoonPosition = null;
    let sunBearing: Position = null;
    const behavior = new SmoothCompassBehavior(0.5);
    let canvas: NativeViewElementNode<CanvasView>;

    async function startHeadingListener() {
        if (!listeningForHeading) {
            listeningForHeading = true;

            return startListeningForSensor('heading', onSensor, 100, 0, { headingFilter: 0 });
        }
    }
    async function stopHeadingListener() {
        if (listeningForHeading) {
            listeningForHeading = false;
            return stopListeningForSensor('heading', onSensor);
        }
    }
    let androidDeclination;
    function onSensor(data, sensor: string) {
        switch (sensor) {
            case 'heading':
                if (__ANDROID__ && !('trueHeading' in data) && location) {
                    if (androidDeclination === undefined) {
                        androidDeclination = estimateMagneticField(location.lat, location.lon, location.altitude).getDeclination();
                    }
                    data.trueHeading = data.heading + androidDeclination;
                }
                const newValue = 'trueHeading' in data ? data.trueHeading : data.heading;
                const oldBearing = currentHeading;
                const newBearing = wrap(behavior.updateBearing(oldBearing, newValue, lastHeadingTime ? Math.abs(data.timestamp - lastHeadingTime) : 10), 0, 360);
                if (newBearing !== oldBearing) {
                    currentHeading = newBearing;
                    lastHeadingTime = data.timestamp;
                }
                // on ios accuracy is in degrees so lower is best
                // on android 0 - 4 with highest is best
                const newAccuracy = __ANDROID__ ? 4 - data.accuracy : data.accuracy;
                if (headingAccuracy !== newAccuracy) {
                    DEV_LOG && console.log('headingAccuracy', newAccuracy);
                    executeOnMainThread(() => {
                        headingAccuracy = newAccuracy;
                    });
                }
                break;
        }
    }

    $: setListeningState(updateWithSensor);

    function setListeningState(updateWithSensor) {
        try {
            if (updateWithSensor) {
                startHeadingListener();
            } else {
                stopHeadingListener();
            }
        } catch (error) {
            showError(error);
        }
    }
    setListeningState(updateWithSensor);

    $: {
        if (location) {
            const ddate = date.toDate();
            moonBearing = getMoonPosition(ddate, location.lat, location.lon);
            sunBearing = getPosition(ddate, location.lat, location.lon);
            canvas?.nativeView.invalidate();
        }
    }

    function onNewLocation(e) {
        location = e.data;
    }
    onMount(() => {
        if (updateWithUserLocation) {
            const module = getMapContext().mapModule('userLocation');
            if (module) {
                module.on('location', onNewLocation);
                // onNewLocation({ data: module.lastUserLocation } as any);
            }
        }
    });
    onDestroy(() => {
        try {
            stopHeadingListener();
        } catch (err) {
            console.error('stopHeadingListener', err, err['stack']);
        }
        const module = getMapContext().mapModule('userLocation');
        if (module) {
            module.off('location', onNewLocation);
        }
    });
    const paint = new Paint();
    const moonShadow = new Path();
    // the size of the sun and the moon, a fraction of the dial radius, and its floor
    const BODY_UNIT = 0.2;
    const MIN_BODY_UNIT = 9;
    const BELOW_HORIZON_ALPHA = 140;
    const SUN_RAYS = 8;

    /** The design's sun: an orange disc with eight rays, hollow with black rays on e-ink. */
    function drawSun(canvas: Canvas, x: number, y: number, unit: number, belowHorizon: boolean) {
        const alpha = belowHorizon ? BELOW_HORIZON_ALPHA : 255;
        const color = isEInk ? '#000000' : dark ? '#FFB02E' : '#F9A825';
        paint.setStyle(isEInk ? Style.STROKE : Style.FILL);
        paint.setStrokeWidth(Math.max(1.5, unit * 0.12));
        paint.setColor(color);
        paint.setAlpha(alpha);
        canvas.drawCircle(x, y, unit * 0.5, paint);
        paint.setStyle(Style.STROKE);
        for (let ray = 0; ray < SUN_RAYS; ray++) {
            const angle = (ray * 2 * Math.PI) / SUN_RAYS;
            canvas.drawLine(x + Math.cos(angle) * unit * 0.72, y + Math.sin(angle) * unit * 0.72, x + Math.cos(angle) * unit, y + Math.sin(angle) * unit, paint);
        }
    }

    /** A crescent open to the right: the disc with a second one cut out of it. */
    function drawMoon(canvas: Canvas, x: number, y: number, unit: number, belowHorizon: boolean) {
        const radius = unit * 0.6;
        moonShadow.reset();
        moonShadow.addCircle(x + unit * 0.3, y - unit * 0.1, radius * 0.85, Direction.CW);
        paint.setColor(isEInk ? '#000000' : dark ? '#C9CBD8' : '#A9ABB8');
        paint.setAlpha(belowHorizon ? BELOW_HORIZON_ALPHA : 255);
        canvas.save();
        canvas.clipPath(moonShadow, Op.DIFFERENCE);
        paint.setStyle(isEInk ? Style.STROKE : Style.FILL);
        paint.setStrokeWidth(Math.max(1.5, unit * 0.12));
        canvas.drawCircle(x, y, radius, paint);
        canvas.restore();
    }
    const textPaint = new Paint();
    textPaint.textSize = 12;
    textPaint.color = 'white';

    const svg = new SVG();
    svg.width = { unit: '%', value: 1 };
    svg.height = { unit: '%', value: 1 };
    svg.stretch = 'aspectFit';
    svg.cache = true;
    svg.src = '~/assets/svgs/needle.svg';

    function onCanvasDrawBeforeText({ canvas, rotation }: { canvas: Canvas; object: CanvasView; delta: number; rotation: number }) {
        const w = canvas.getWidth();
        const h = canvas.getHeight();
        const rx = w / 2;
        const ry = h / 2;
        if (updateWithSensor) {
            canvas.save();
            canvas.translate(rx, ry);
            canvas.rotate(-rotation);
            canvas.scale(0.9, 0.9);
            canvas.translate(-rx, -ry);
            svg.drawOnCanvas(canvas, null);
            canvas.restore();
        }
    }
    function onCanvasDraw({ canvas, delta, rotation }: { canvas: Canvas; object: CanvasView; delta: number; rotation: number }) {
        const w = canvas.getWidth();
        const h = canvas.getHeight();
        const rx = w / 2;
        const ry = h / 2;
        const radius = Math.min(rx, ry);

        function getCenter(bearing: number, altitude: number) {
            const rad = TO_RAD * ((bearing - 90) % 360);
            const ryd = (radius - delta) * (1 - Math.max(0, altitude) / 90);
            const result = [rx + Math.cos(rad) * ryd, ry + +Math.sin(rad) * ryd];
            return result;
        }
        if (moonBearing !== null) {
            // the sun over the moon, the dial's pivot between them
            const unit = Math.max(MIN_BODY_UNIT, radius * BODY_UNIT);
            const moonCenter = getCenter(moonBearing.azimuth, moonBearing.altitude);
            drawMoon(canvas, moonCenter[0], moonCenter[1], unit, moonBearing.altitude < 0);
            const sunCenter = getCenter(sunBearing.azimuth, sunBearing.altitude);
            drawSun(canvas, sunCenter[0], sunCenter[1], unit, sunBearing.altitude < 0);
            paint.setStyle(Style.FILL);
            paint.setAlpha(255);
            paint.setColor(isEInk ? '#000000' : colorOnSurface);
            canvas.drawCircle(rx, ry, Math.max(2, radius * 0.035), paint);
        }
        if (location && aimingItems?.length) {
            paint.setStyle(Style.FILL);
            paint.setAlpha(255);
            aimingItems.forEach((item) => {
                canvas.save();
                const center = packageService.getItemCenter(item);
                const bearing = getBearing(location, center);
                const centerCanvas = getCenter(bearing, 0);
                paint.setColor(colorPrimary);
                canvas.translate(centerCanvas[0], centerCanvas[1]);
                canvas.drawCircle(0, 0, 5, paint);
                const distance = getDistanceSimple(center, location);
                const text = formatter.getItemTitle(item) + ' ' + formatDistance(distance);
                const staticLayout = new StaticLayout(text, textPaint, radius, LayoutAlignment.ALIGN_NORMAL, 1, 0, true);
                const textW = Math.min(Utils.calcTextSize(textPaint, text).width, staticLayout.getWidth());
                const textH = staticLayout.getHeight();
                const bearingRotated = (bearing + rotation + 360) % 360;
                let textX = 0;
                let textY = 0;
                if (bearingRotated > 340 || bearingRotated < 20) {
                    textY += 10;
                } else if (bearingRotated > 160 && bearingRotated < 200) {
                    textY -= 10 + textH;
                } else if (bearingRotated >= 200) {
                    textY -= textH / 2;
                    textX += 10 + textW / 2;
                } else {
                    textY -= textH / 2;
                    textX -= 10 + textW / 2;
                }
                canvas.rotate(-rotation);
                canvas.translate(textX - textW / 2, textY);
                paint.setColor('#444444aa');
                canvas.drawRoundRect(-2, -1, textW + 4, textH + 2, 2, 2, paint);
                staticLayout.draw(canvas);
                canvas.restore();
            });
        }
    }
    const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    function cardinal(heading: number) {
        return CARDINALS[Math.round(heading / 45) % 8];
    }
</script>

<gesturerootview class={standalone ? 'bottomsheet' : null} height={height + (standalone ? 64 : 0)} rows={standalone ? 'auto,*,auto' : '*,auto'} {...$$restProps}>
    {#if standalone}
        <PanelHeader icon="mdi-compass-outline" subtitle={updateWithSensor ? `${Math.round(currentHeading)}° ${cardinal(currentHeading)}` : null} title={lc('compass')}>
            <Pill icon="mdi-rotate-orbit" label={lc('sensor')} selected={updateWithSensor} on:tap={() => (updateWithSensor = !updateWithSensor)} />
        </PanelHeader>
    {/if}
    <CompassDialView
        onDraw={onCanvasDraw}
        onDrawBeforeText={onCanvasDrawBeforeText}
        rotation={updateWithSensor ? -currentHeading : 0}
        row={standalone ? 1 : 0}
        bind:canvas />
    <!-- a calibration hint in the design's danger outline -->
    <label
        borderColor={colorError}
        borderRadius={14}
        borderWidth={1}
        color={colorError}
        fontSize={12}
        horizontalAlignment="center"
        margin="0 16 8 16"
        padding="6 12"
        row={standalone ? 2 : 1}
        textWrap={true}
        visibility={updateWithSensor && headingAccuracy >= 2 ? 'visible' : 'collapse'}>
        <cspan fontFamily={$fonts.mdi} fontSize={14} text="mdi-rotate-3d-variant " />
        <cspan text={lc('calibration_needed')} />
    </label>
</gesturerootview>
