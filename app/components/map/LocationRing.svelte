<script lang="ts">
    // The ring that turns around the locate button until the fix arrives: a track and a quarter of an arc.
    // It runs only while `spinning`, nothing animates once the fix is there.
    import { Canvas, CanvasView, Paint, RectF, Style, parseCap } from '@nativescript-community/ui-canvas';
    import { Color } from '@nativescript/core';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { reducedMotion } from '~/components/ui/motion';
    import { isEInk } from '~/helpers/theme';

    export let size: number;
    export let color: string;
    export let spinning = false;

    const STROKE = 3;
    const ARC = { start: -70, sweep: 100 };
    let ring: NativeViewElementNode<CanvasView>;
    let animation: ReturnType<CanvasView['animate']> = null;
    const track = new Paint();
    const arc = new Paint();
    for (const paint of [track, arc]) {
        paint.setStyle(Style.STROKE);
        paint.strokeWidth = STROKE;
    }
    arc.strokeCap = parseCap('round');

    function onDraw({ canvas }: { canvas: Canvas }) {
        track.color = isEInk ? new Color('#cccccc') : new Color(color).setAlpha(56);
        arc.color = isEInk ? 'black' : color;
        const inset = STROKE / 2;
        const bounds = new RectF(inset, inset, size - inset, size - inset);
        canvas.drawOval(bounds, track);
        canvas.drawArc(bounds, ARC.start, ARC.sweep, false, arc);
    }

    function spin(on: boolean) {
        if (!ring) {
            return;
        }
        animation?.cancel();
        animation = null;
        ring.nativeView.rotate = 0;
        if (on && !reducedMotion()) {
            animation = ring.nativeView.animate({ rotate: 360, duration: 900, iterations: Number.POSITIVE_INFINITY, curve: 'linear' });
        }
    }
    $: spin(spinning);
</script>

<canvasview bind:this={ring} height={size} isUserInteractionEnabled={false} visibility={spinning ? 'visible' : 'collapse'} width={size} {...$$restProps} on:draw={onDraw} />
