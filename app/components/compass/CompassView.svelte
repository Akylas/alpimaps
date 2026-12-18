<script lang="ts">
    import { estimateMagneticField, startListeningForSensor, stopListeningForSensor } from '@nativescript-community/sensors';
    import { Canvas, CanvasView, Direction, LayoutAlignment, Op, Paint, Path, StaticLayout, Style } from '@nativescript-community/ui-canvas';
    import type { MapPos } from '~/utils/geo';
    import { Utils } from '@nativescript-community/ui-chart/utils/Utils';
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
    import { colors, fonts, windowInset, windowSize } from '~/variables';
    import CompassDialView from './CompassDialView.svelte';
    import Pill from '../common/Pill.svelte';
    import SettingsSheet from '~/components/ui/SettingsSheet.svelte';
    import { SHEET_HANDLE_SPACE, sheetListPadding } from '~/components/ui/metrics';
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
            try {
                await startListeningForSensor('heading', onSensor, 100, 0, { headingFilter: 0 });
            } catch (error) {
                // no magnetometer (a simulator): the compass stays on its last heading instead of killing the app
                listeningForHeading = false;
                DEV_LOG && console.log('heading sensor unavailable', error);
            }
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
    const BODY_UNIT = 0.17;
    // how far from the centre they sit, a fraction of the dial radius: inside the ring of the N S E W letters (0.48 to 0.68)
    const BODY_HORIZON = 0.3;
    const BODY_ZENITH = 0.1;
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

    function onCanvasDraw({ canvas, delta, radius: dialRadius, rotation }: { canvas: Canvas; object: CanvasView; delta: number; radius: number; rotation: number }) {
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
        // the sun and the moon stay inside the letters' ring: the horizon on BODY_HORIZON, the zenith on BODY_ZENITH
        function getBodyCenter(bearing: number, altitude: number) {
            const rad = TO_RAD * ((bearing - 90) % 360);
            const distance = dialRadius * (BODY_HORIZON - (BODY_HORIZON - BODY_ZENITH) * (Math.max(0, altitude) / 90));
            return [rx + Math.cos(rad) * distance, ry + Math.sin(rad) * distance];
        }
        if (moonBearing !== null) {
            // the sun over the moon, the dial's pivot between them
            const unit = Math.max(MIN_BODY_UNIT, dialRadius * BODY_UNIT);
            const moonCenter = getBodyCenter(moonBearing.azimuth, moonBearing.altitude);
            drawMoon(canvas, moonCenter[0], moonCenter[1], unit, moonBearing.altitude < 0);
            const sunCenter = getBodyCenter(sunBearing.azimuth, sunBearing.altitude);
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
                paint.setColor('#000000');
                canvas.drawRoundRect(-2, -1, textW + 4, textH + 2, 2, 2, paint);
                staticLayout.draw(canvas);
                canvas.restore();
            });
        }
    }
    const CARDINALS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    function cardinal(heading: number) {
        return CARDINALS[Math.round(heading / 22.5) % 16];
    }
</script>


{#if standalone}
    <!-- the sheet of the design: the compass and its heading, the sensor chip, the dial, the calibration hint -->
    <SettingsSheet heightRatio={0.64} {...$$restProps}>
        <stacklayout paddingBottom={sheetListPadding($windowInset.bottom)}>
            <gridlayout class="ui-sheet-header" columns="auto,*,auto" marginTop={SHEET_HANDLE_SPACE}>
                <label class="ui-sheet-header-icon" fontFamily={$fonts.ph} text="ph-compass" />
                <stacklayout col={1} verticalAlignment="middle">
                    <label class="ui-sheet-header-title" lineBreak="end" maxLines={1} text={lc('compass')} />
                    <label class="ui-sheet-header-subtitle" lineBreak="end" maxLines={1} text={updateWithSensor ? `${Math.round(currentHeading)}° ${cardinal(currentHeading)}` : ''} visibility={updateWithSensor ? 'visible' : 'collapse'} />
                </stacklayout>
                <Pill col={2} icon="ph-compass" iconFontFamily={$fonts.ph} label={lc('sensor')} selected={updateWithSensor} size="small" on:tap={() => (updateWithSensor = !updateWithSensor)} />
            </gridlayout>
            <CompassDialView height={Math.min($windowSize.width - 32, 340)} margin="4 16 8 16" onDraw={onCanvasDraw} rotation={updateWithSensor ? -currentHeading : 0} bind:canvas />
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
                textWrap={true}
                visibility={updateWithSensor && headingAccuracy >= 2 ? 'visible' : 'collapse'}>
                <cspan fontFamily={$fonts.ph} fontSize={14} text="ph-arrows-clockwise " />
                <cspan text={lc('calibration_needed')} />
            </label>
        </stacklayout>
    </SettingsSheet>
{:else}
    <!-- the dial of another view (the astronomy sheet), its sensor chip under it -->
    <gesturerootview height={height} rows="*,auto,auto" {...$$restProps}>
        <CompassDialView onDraw={onCanvasDraw} rotation={updateWithSensor ? -currentHeading : 0} bind:canvas />
        <Pill horizontalAlignment="center" icon="ph-compass" iconFontFamily={$fonts.ph} label={lc('sensor')} margin="4 0 8 0" row={1} selected={updateWithSensor} on:tap={() => (updateWithSensor = !updateWithSensor)} />
        <label
            borderColor={colorError}
            borderRadius={14}
            borderWidth={1}
            color={colorError}
            fontSize={12}
            horizontalAlignment="center"
            margin="0 16 8 16"
            padding="6 12"
            row={2}
            textWrap={true}
            visibility={updateWithSensor && headingAccuracy >= 2 ? 'visible' : 'collapse'}>
            <cspan fontFamily={$fonts.ph} fontSize={14} text="ph-arrows-clockwise " />
            <cspan text={lc('calibration_needed')} />
        </label>
    </gesturerootview>
{/if}
