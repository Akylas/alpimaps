<script lang="ts">
    import { Align, Canvas, CanvasView, Paint, Style } from '@nativescript-community/ui-canvas';
    import { AbsoluteLayout } from '@nativescript/core';
    import { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { isEInk } from '~/helpers/theme';
    import { showToolTip } from '~/utils/ui';
    import { actionBarButtonHeight, colors, fonts } from '~/variables';

    let { colorAccentContainer, colorOnPrimary, colorOnSurface, colorOnSurfaceVariant, colorPrimary } = $colors;
    $: ({ colorAccentContainer, colorOnPrimary, colorOnSurface, colorOnSurfaceVariant, colorPrimary } = $colors);

    export let orientation = 'vertical';
    export let buttons = [];

    export let fontFamily = $fonts.mdi;

    export let small = false;
    export let gray = false;
    export let white = false;
    export let color = null;
    export let fontSize = null;
    export let buttonSize = small ? 30 : $actionBarButtonHeight;
    export let selectedColor = white ? 'white' : undefined;
    /** hairlines between the buttons, none when unset */
    export let separatorColor: string = null;

    let canvas: NativeViewElementNode<CanvasView>;
    let ripple: NativeViewElementNode<AbsoluteLayout>;
    let width = 0;
    let height = 0;
    let buttonsLength = 0;
    let rippleColor = colorOnSurface;
    let defaultFontSize;

    $: defaultFontSize = small ? 16 : 24;

    $: {
        buttonsLength = visibleButtons(buttons).length;
        canvas?.nativeView.invalidate();
    }
    $: width = orientation === 'vertical' ? buttonSize : buttonsLength * buttonSize;
    $: height = orientation === 'vertical' ? buttonsLength * buttonSize : buttonSize;
    $: rippleColor = color || gray ? colorOnSurfaceVariant : colorOnSurface;

    let iconPaint: Paint;
    let activePaint: Paint;
    let separatorPaint: Paint;

    function visibleButtons(but = buttons) {
        return but.filter((b) => b.visible !== false);
    }

    // a count on a button (the trains followed): a disc on its corner, black on e-ink
    const BADGE_RADIUS = 9;
    let badgePaint: Paint;
    let badgeTextPaint: Paint;
    function drawBadge(canvas: Canvas, count: number, centerX: number, centerY: number) {
        if (!badgePaint) {
            badgePaint = new Paint();
            badgePaint.setStyle(Style.FILL);
            badgeTextPaint = new Paint();
            badgeTextPaint.setTextAlign(Align.CENTER);
            badgeTextPaint.textSize = 12;
            badgeTextPaint.setFontWeight('bold');
        }
        badgePaint.color = isEInk ? 'black' : colorPrimary;
        badgeTextPaint.color = isEInk ? 'white' : colorOnPrimary;
        canvas.drawCircle(centerX, centerY, BADGE_RADIUS, badgePaint);
        const metrics = badgeTextPaint.getFontMetrics();
        canvas.drawText(`${count}`, centerX, centerY - (metrics.ascent + metrics.descent) / 2, badgeTextPaint);
    }

    function onDraw({ canvas, object }: { canvas: Canvas; object: CanvasView }) {
        try {
            const buttonsFontSize = fontSize || defaultFontSize;
            if (!iconPaint) {
                iconPaint = new Paint();
                iconPaint.fontFamily = fontFamily || $fonts.mdi;
                iconPaint.textSize = buttonsFontSize;
                iconPaint.setTextAlign(Align.CENTER);
            }
            const metrics = iconPaint.getFontMetrics();
            let deltaX = buttonSize / 2;
            let deltaY = (metrics.descent - metrics.ascent) / 2 - buttonSize / 2 - 3;
            const offsetX = orientation === 'vertical' ? 0 : buttonSize;
            const offsetY = orientation === 'vertical' ? buttonSize : 0;

            if (!activePaint) {
                activePaint = new Paint();
                activePaint.setStyle(Style.FILL);
            }
            let position = 0;
            for (let index = 0; index < buttons.length; index++) {
                const button = buttons[index];
                if (button.visible === false) {
                    continue;
                }
                if (button.fontFamily) {
                    iconPaint.fontFamily = button.fontFamily;
                } else {
                    iconPaint.fontFamily = fontFamily || $fonts.mdi;
                }
                let btcolor;
                if (button.isSelected) {
                    // an active button sits on a tinted disc (black on e-ink)
                    activePaint.color = isEInk ? 'black' : colorAccentContainer;
                    const centerX = orientation === 'vertical' ? buttonSize / 2 : (position + 0.5) * buttonSize;
                    const centerY = orientation === 'vertical' ? (position + 0.5) * buttonSize : buttonSize / 2;
                    canvas.drawCircle(centerX, centerY, buttonSize / 2 - 3, activePaint);
                    btcolor = isEInk ? 'white' : button.selectedColor || selectedColor || colorPrimary;
                } else {
                    btcolor = button.color || color || (!button.isEnabled || button.gray || gray ? colorOnSurfaceVariant : colorOnSurface);
                }
                iconPaint.color = btcolor;
                deltaX += offsetX;
                deltaY += offsetY;
                canvas.drawText(button.text, deltaX, deltaY, iconPaint);
                if (button.badge > 0) {
                    drawBadge(canvas, button.badge, orientation === 'vertical' ? buttonSize * 0.74 : (position + 0.74) * buttonSize, orientation === 'vertical' ? (position + 0.26) * buttonSize : buttonSize * 0.26);
                }
                position++;
            }
            if (separatorColor) {
                if (!separatorPaint) {
                    separatorPaint = new Paint();
                    separatorPaint.setStyle(Style.STROKE);
                    separatorPaint.strokeWidth = 1;
                }
                separatorPaint.color = separatorColor;
                // inset, so the lines read as dividers and not as a grid
                const inset = buttonSize / 5;
                for (let index = 1; index < buttonsLength; index++) {
                    const position = index * buttonSize;
                    if (orientation === 'vertical') {
                        canvas.drawLine(inset, position, buttonSize - inset, position, separatorPaint);
                    } else {
                        canvas.drawLine(position, inset, position, buttonSize - inset, separatorPaint);
                    }
                }
            }
        } catch (err) {
            console.error(err, err.stack);
        }
    }
    // Bounds check needed: gestures report positions anywhere in the view, including padding
    // past the last button.
    function buttonAt(event) {
        const currentButtons = visibleButtons();
        const index = Math.floor((orientation === 'vertical' ? event.getY() : event.getX()) / buttonSize);
        return index >= 0 && index < currentButtons.length ? currentButtons[index] : null;
    }
    function onTap(event) {
        // Android may deliver one gesture twice (same coords a few ms apart).
        // DEV_LOG && console.log('ButtonBar tap', Date.now(), Math.round(event.getX()), Math.round(event.getY()));
        const button = buttonAt(event);
        // the ripple view sits on the tapped button: a popover anchors on it, not on the whole bar
        placeRipple(event);
        button?.onTap?.(event, button, ripple.nativeView);
    }
    function onLongPress(event) {
        // DEV_LOG && console.log('ButtonBar longPress', Date.now(), Math.round(event.getX()), Math.round(event.getY()));
        const button = buttonAt(event);
        if (!button) {
            return;
        }
        if (button.onLongPress) {
            button.onLongPress(event, button);
        } else if (button.tooltip) {
            showToolTip(button.tooltip);
        }
    }
    function placeRipple(event) {
        ripple.nativeView.marginLeft = Math.floor(event.getX() / buttonSize) * buttonSize;
        ripple.nativeView.marginTop = Math.floor(event.getY() / buttonSize) * buttonSize;
    }
    function onTouch(event) {
        if (event.action === 'down') {
            placeRipple(event);
            if (__ANDROID__) {
                ripple.nativeView.nativeView.dispatchTouchEvent(event.android);
            } else if (__IOS__) {
                ripple.nativeView.nativeView.touchesBeganWithEvent(event.ios.touches, event.ios.event);
            }
            // console.log('onTouch', event.getX(), event.getY(), rippleX, rippleY);
        }
    }
    const rippleX = 0;
    const rippleY = 0;
</script>

<canvasview bind:this={canvas} {height} {width} on:draw={onDraw} {...$$restProps} on:touch={onTouch} on:tap={onTap} on:longPress={onLongPress}>
    <absolutelayout
        bind:this={ripple}
        borderRadius="{buttonSize / 2}}"
        height={buttonSize}
        horizontalAlignment="left"
        marginLeft={rippleX}
        marginTop={rippleY}
        {rippleColor}
        verticalAlignment="top"
        width={buttonSize} />
</canvasview>
