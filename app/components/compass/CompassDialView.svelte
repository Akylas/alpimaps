<script context="module" lang="ts">
    import { Align, Canvas, CanvasView, Paint, Path, Rect, Style } from '@nativescript-community/ui-canvas';
    import { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { lu } from '~/helpers/locale';
    import { currentRealTheme, isDarkTheme, isEInk, onThemeChanged } from '~/helpers/theme';
    import { TO_RAD } from '~/utils/geo';
    import { colors } from '~/variables';

    /** A ring of ticks as one path: `inner` and `outer` are distances from the centre. */
    function dialTicks(center: { x; y }, inner: number, outer: number, spacing: number, skipEvery = 0, path: Path = new Path()): Path {
        path.reset();
        for (let angle = 0; angle < 360; angle += spacing) {
            if (skipEvery && angle % skipEvery === 0) {
                continue;
            }
            const tickX = Math.cos(TO_RAD * angle);
            const tickY = Math.sin(TO_RAD * angle);
            path.moveTo(center.x + tickX * inner, center.y + tickY * inner);
            path.lineTo(center.x + tickX * outer, center.y + tickY * outer);
        }
        return path;
    }

    /** The face and the rim of the dial (screens/as.jpg): cool white in light, navy in dark, plain black and white on e-ink. */
    function dialPalette(dark: boolean) {
        return dark ? { face: '#10132B', rim: '#3A3F5E', minor: '#8A8FA8' } : { face: '#F4F5FB', rim: '#C9CCD8', minor: '#8C90A0' };
    }

    // all of these are fractions of the dial radius
    const MINOR_TICK = { inner: 0.87, outer: 0.95, width: 0.018 };
    const MAJOR_TICK = { inner: 0.76, outer: 0.96, width: 0.04 };
    export const LETTER_SIZE = 0.2;
    export const LETTER_RADIUS = 0.58;
    const NORTH_MARK = { halfWidth: 0.11, top: 1.05, apex: 0.9 };
    const MIN_MINOR_WIDTH = 1;
    const MIN_MAJOR_WIDTH = 2.5;
    /** room around the dial for the north mark */
    const DIAL_MARGIN = 10;
    const RIM_WIDTH = 1.5;
    const RIM_WIDTH_EINK = 2.5;

    const paint = new Paint();
    paint.setStyle(Style.FILL);
    const textPaint = new Paint();
    textPaint.setTextAlign(Align.CENTER);
    textPaint.fontWeight = 'bold';
    const rect = new Rect(0, 0, 0, 0);
    const northMark = new Path();
</script>

<script lang="ts">
    let { colorError, colorOnSurface, colorPrimary } = $colors;
    $: ({ colorError, colorOnSurface, colorPrimary } = $colors);
    $: dial = isEInk ? { face: '#ffffff', rim: '#000000', minor: '#000000' } : dialPalette(isDarkTheme($currentRealTheme));
    export let drawInsideGrid = false;
    export let tickColor: string = null;
    export let cardinalTickColor: string = null;
    export let rotation = 0;
    export let onDraw: (event: { canvas: Canvas; object: CanvasView; delta: number; radius: number; center: { x: number; y: number }; rotation: number }) => void = null;
    export let onDrawBeforeText: (event: { canvas: Canvas; object: CanvasView; delta: number; radius: number; center: { x: number; y: number }; rotation: number }) => void = null;

    export let canvas: NativeViewElementNode<CanvasView>;
    let minorTicks: Path;
    let majorTicks: Path;
    function refreshGeometries() {
        minorTicks = null;
        majorTicks = null;
        canvas?.nativeView?.invalidate();
    }

    function redraw(unusedArg?) {
        canvas?.nativeView?.invalidate();
    }

    onThemeChanged(redraw);

    $: redraw(rotation);
    $: redraw(dial);

    // upright whatever the dial's rotation; `y` is the baseline
    function drawLetter(canvas: Canvas, text: string, x: number, y: number, textHeight: number) {
        if (rotation === 0) {
            canvas.drawText(text, x, y, textPaint);
        } else {
            canvas.save();
            canvas.translate(x, y - textHeight / 2);
            canvas.rotate(-rotation);
            canvas.drawText(text, 0, textHeight / 2, textPaint);
            canvas.restore();
        }
    }

    function draw({ canvas, object }: { canvas: Canvas; object: CanvasView }) {
        try {
            const width = canvas.getWidth();
            const height = canvas.getHeight();

            const compassSize = Math.min(height, width);
            const delta = DIAL_MARGIN;
            const radius = compassSize / 2 - delta;
            const center = { x: width / 2, y: height / 2 };
            const rimWidth = isEInk ? RIM_WIDTH_EINK : RIM_WIDTH;

            if (!minorTicks) {
                minorTicks = dialTicks(center, MINOR_TICK.inner * radius, MINOR_TICK.outer * radius, 15, 45);
            }
            if (!majorTicks) {
                majorTicks = dialTicks(center, MAJOR_TICK.inner * radius, MAJOR_TICK.outer * radius, 45);
            }

            paint.setStyle(Style.FILL);
            paint.color = dial.face;
            canvas.drawCircle(center.x, center.y, radius, paint);

            if (rotation !== 0) {
                canvas.translate(center.x, center.y);
                canvas.rotate(rotation);
                canvas.translate(-center.x, -center.y);
            }

            paint.setStyle(Style.STROKE);
            paint.strokeWidth = rimWidth;
            paint.color = dial.rim;
            canvas.drawCircle(center.x, center.y, radius - rimWidth / 2, paint);

            if (drawInsideGrid) {
                paint.strokeWidth = 1;
                paint.color = isEInk ? '#000000' : dial.rim;
                canvas.drawLine(center.x, center.y - radius, center.x, center.y + radius, paint);
                canvas.drawLine(center.x - radius, center.y, center.x + radius, center.y, paint);
                canvas.drawCircle(center.x, center.y, radius * 0.66, paint);
                canvas.drawCircle(center.x, center.y, radius * 0.33, paint);
            }

            paint.strokeWidth = Math.max(MIN_MINOR_WIDTH, MINOR_TICK.width * radius);
            paint.color = tickColor || dial.minor;
            canvas.drawPath(minorTicks, paint);
            paint.strokeWidth = Math.max(MIN_MAJOR_WIDTH, MAJOR_TICK.width * radius);
            paint.color = cardinalTickColor || (isEInk ? '#000000' : colorPrimary);
            canvas.drawPath(majorTicks, paint);

            // the filled arrow on the rim over the north tick
            northMark.reset();
            northMark.moveTo(center.x - NORTH_MARK.halfWidth * radius, center.y - NORTH_MARK.top * radius);
            northMark.lineTo(center.x + NORTH_MARK.halfWidth * radius, center.y - NORTH_MARK.top * radius);
            northMark.lineTo(center.x, center.y - NORTH_MARK.apex * radius);
            northMark.close();
            paint.setStyle(Style.FILL);
            canvas.drawPath(northMark, paint);

            onDrawBeforeText?.({ canvas, object, delta: delta + rimWidth, center, radius, rotation });

            textPaint.textSize = LETTER_SIZE * radius;
            textPaint.getTextBounds('W', 0, 1, rect);
            const textHeight = rect.height();
            const letterOffset = LETTER_RADIUS * radius;
            const baseline = textHeight / 2;
            textPaint.color = isEInk ? '#000000' : colorError;
            drawLetter(canvas, lu('N'), center.x, center.y - letterOffset + baseline, textHeight);
            textPaint.color = isEInk ? '#000000' : colorOnSurface;
            drawLetter(canvas, lu('S'), center.x, center.y + letterOffset + baseline, textHeight);
            drawLetter(canvas, lu('W'), center.x - letterOffset, center.y + baseline, textHeight);
            drawLetter(canvas, lu('E'), center.x + letterOffset, center.y + baseline, textHeight);

            onDraw?.({ canvas, object, delta: delta + rimWidth, center, radius, rotation });
        } catch (error) {
            console.error(error, error.stack);
        }
    }
</script>

<canvasview bind:this={canvas} on:draw={draw} on:layoutChanged={refreshGeometries} {...$$restProps} />
