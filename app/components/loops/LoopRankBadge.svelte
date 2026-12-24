<script lang="ts">
    // The rank of a loop in a disc of the colour of its score, and round it a ring that fills as much as the score: 100 is all round. The ring is the
    // same colour on a track of its own, so it reads over the card and next to the disc.
    import { Align, Canvas, CanvasView, Paint, RectF, Style, parseCap } from '@nativescript-community/ui-canvas';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { Color } from '@nativescript/core';
    import { isEInk } from '~/helpers/theme';

    export let rank: number;
    /** 0 to 100 */
    export let score: number;
    /** `#rrggbb`: the colour of the score */
    export let color: string;
    export let size = 46;

    const STROKE = 3.5;
    /** between the ring and the disc */
    const GAP = 3;
    let canvas: NativeViewElementNode<CanvasView>;
    $: if (rank || score || color) {
        canvas?.nativeView?.invalidate();
    }

    const track = new Paint();
    track.setStyle(Style.STROKE);
    track.strokeWidth = STROKE;
    const arc = new Paint();
    arc.setStyle(Style.STROKE);
    arc.strokeWidth = STROKE;
    arc.strokeCap = parseCap('round');
    arc.setAntiAlias(true);
    const disc = new Paint();
    disc.setStyle(Style.FILL);
    disc.setAntiAlias(true);
    const number = new Paint();
    number.setTextAlign(Align.CENTER);
    number.fontWeight = 'bold';
    number.color = 'white';
    number.setAntiAlias(true);

    function onDraw({ canvas: surface }: { canvas: Canvas }) {
        const centre = size / 2;
        const inset = STROKE / 2;
        const ring = new RectF(inset, inset, size - inset, size - inset);
        track.color = isEInk ? new Color('#cccccc') : new Color(color).setAlpha(60);
        surface.drawOval(ring, track);
        arc.color = isEInk ? 'black' : color;
        surface.drawArc(ring, -90, (Math.max(0, Math.min(score, 100)) / 100) * 360, false, arc);
        disc.color = isEInk ? 'black' : color;
        surface.drawCircle(centre, centre, centre - STROKE - GAP, disc);
        number.textSize = size * 0.4;
        // the baseline of a centred text sits a third of its size under the middle
        surface.drawText(`${rank}`, centre, centre + number.textSize / 3, number);
    }
</script>

<canvasview bind:this={canvas} height={size} isUserInteractionEnabled={false} width={size} {...$$restProps} on:draw={onDraw} />
