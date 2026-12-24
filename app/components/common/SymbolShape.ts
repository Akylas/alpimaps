import { Align, Canvas, Direction, LayoutAlignment, Paint, Path, StaticLayout, Style } from '@nativescript-community/ui-canvas';
import Shape, { colorProperty, lengthProperty, numberProperty, stringProperty } from '@nativescript-community/ui-canvas/shapes/shape';
import { Color, CoreTypes, Length, PercentLength, Utils } from '@nativescript/core';
import { osmicon } from '~/helpers/formatter';

const specialShapes = ['shell_modern', 'triangle_turned', 'triangle_line', 'rectangle_line', 'red_diamond', 'drop_line', 'diamond_line', 'urned_T', 'white_foot'];

const shapepaint = new Paint();
shapepaint.setFontFamily('osm');
shapepaint.setTextSize(34);
const textpaint = new Paint();
textpaint.setFontWeight('500');
textpaint.setTextSize(18);
textpaint.setTextAlign(Align.CENTER);

// a capital or a digit of the medium weight, in em
const AVERAGE_GLYPH_WIDTH = 0.62;
const MIN_REF_FONT_SIZE = 8;
// the size the osm icon font glyphs and their offsets are drawn for: a smaller symbol (the sheet header's) scales them down
const DESIGN_SIZE = 34;

const path = new Path();

export default class SymbolShape extends Shape {
    @numberProperty scale = 1;
    @numberProperty maxFontSize = 18;
    @stringProperty symbol: string;
    @colorProperty({ nonPaintProp: true }) color: Color;
    @lengthProperty left = CoreTypes.zeroLength;
    @lengthProperty top = CoreTypes.zeroLength;
    drawOnCanvas(canvas: Canvas) {
        SymbolShape.drawSymbolOnCanvas(canvas, {
            width: this.width,
            height: this.height,
            left: this.left,
            top: this.top,
            color: this.color,
            scale: this.scale,
            symbol: this.symbol,
            maxFontSize: this.maxFontSize
        });
    }

    static drawSymbolOnCanvas(canvas: Canvas, args: { symbol; left; top; width; height; color; scale; maxFontSize }) {
        const availableWidth = Utils.layout.toDevicePixels(canvas.getWidth());
        const availableHeight = Utils.layout.toDevicePixels(canvas.getHeight());
        const width = Utils.layout.toDeviceIndependentPixels(PercentLength.toDevicePixels(args.width, 0, availableWidth));
        const height = Utils.layout.toDeviceIndependentPixels(PercentLength.toDevicePixels(args.height, 0, availableHeight));
        const left = Utils.layout.toDeviceIndependentPixels(Length.toDevicePixels(args.left));
        const top = Utils.layout.toDeviceIndependentPixels(Length.toDevicePixels(args.top));
        const symbol = args.symbol || `blue:white:${args.color || 'blue'}_bar`;
        const unit = height / DESIGN_SIZE;
        shapepaint.setTextSize(height);
        path.reset();
        path.addRoundRect(left, top, left + width, height + top, 3, 3, Direction.CW);

        canvas.clipPath(path);
        try {
            const [waycolor, backgroundOrEmpty = 'white', ...others] = String(symbol).split(':');
            // empty, as in `red::white_upper:red_lower:965:black`: no background
            const background = backgroundOrEmpty || 'none';
            if (background !== 'none') {
                const [backgroundColor, form] = background.split('_');
                shapepaint.setColor(backgroundColor);
                if (form === 'round') {
                    canvas.drawOval(left, top, left + width, height + top, shapepaint);
                } else if (form === 'circle') {
                    shapepaint.setStyle(Style.STROKE);
                    canvas.drawOval(left, top, left + width, height + top, shapepaint);
                    shapepaint.setStyle(Style.FILL);
                } else if (form === 'frame') {
                    shapepaint.setStyle(Style.STROKE);
                    canvas.drawRect(left, top, left + width, height + top, shapepaint);
                    shapepaint.setStyle(Style.FILL);
                } else {
                    canvas.drawRect(left, top, left + width, height + top, shapepaint);
                }
            }
            const length = others.length;
            if (length > 0) {
                // osmc:symbol is waycolor:background:foreground[:foreground2][:text:textcolor]: the shapes come first, and have a `_`
                const shapes = [];
                while (shapes.length < length && others[shapes.length].indexOf('_') !== -1) {
                    shapes.push(others[shapes.length]);
                }
                const textIndex = shapes.length || (length > 2 ? 1 : 0);
                for (const foreground of shapes) {
                    const foregroundArray = foreground.split('_');
                    let shape;
                    if (foregroundArray.length === 2 && specialShapes.indexOf(foreground) !== -1) {
                        shapepaint.setColor('white');
                        shape = foreground;
                    } else {
                        const color = foregroundArray.length > 1 ? foregroundArray[0] : foreground || 'white';
                        shapepaint.setColor(color);
                        shape = foregroundArray[foregroundArray.length - 1];
                    }
                    if (shape === 'upper') {
                        // the font has the lower half (`symbol-lower`) and not its twin
                        canvas.drawRect(left, top, left + width, top + height / 2, shapepaint);
                    } else if (shape.length > 1) {
                        // a shape the icon font has no glyph for: nothing to draw, rather than a null text
                        const glyph = osmicon('symbol-' + shape);
                        if (glyph) {
                            // the glyphs fill a square: a wider box stretches them to its width
                            canvas.save();
                            canvas.scale(width / height, 1, left, top);
                            canvas.drawText(glyph, left, height + top - 2 * unit, shapepaint);
                            canvas.restore();
                        } else {
                            DEV_LOG && console.log('SymbolShape: no glyph for', shape);
                        }
                    } else {
                        canvas.drawText(shape, left + 9 * unit, height / 2 + top + 9 * unit, shapepaint);
                    }
                }
                if (others[textIndex]?.length) {
                    try {
                        textpaint.setColor(others[textIndex + 1] || 'black');
                    } catch (error) {
                        console.error('error setting text paint', error);

                        textpaint.setColor('black');
                    }
                    const text = others[textIndex];
                    const textLength = text.length;
                    if (textLength <= 3) {
                        // 18 in a box that is big enough, less in a small one (the sheet header's 22 x 16)
                        const fontSize = Math.max(Math.min(18, (width - 2) / (textLength * AVERAGE_GLYPH_WIDTH), height * 0.75), MIN_REF_FONT_SIZE);
                        textpaint.setTextSize(fontSize);
                        canvas.drawText(text, left + width / 2, height / 2 + top + fontSize * 0.4, textpaint);
                    } else if (!/\s/.test(text)) {
                        // a line ref (VIL03) is one word: smaller on one line, wrapped it is cut in the middle
                        const fontSize = Math.max(Math.min(18, (width - 4) / (textLength * AVERAGE_GLYPH_WIDTH)), MIN_REF_FONT_SIZE);
                        textpaint.setTextSize(fontSize);
                        canvas.drawText(text, left + width / 2, height / 2 + top + fontSize * 0.4, textpaint);
                    } else {
                        const delta = Math.min(Math.max(text.length - 3, 0), 3);
                        const fontSize = Math.max((18 - 2 * delta) * args.scale, args.maxFontSize);
                        textpaint.setTextSize(fontSize);

                        const staticLayout = new StaticLayout(text, textpaint, width, LayoutAlignment.ALIGN_NORMAL, 1, 0, true);
                        const textheight = staticLayout.getHeight();
                        // staticLayout = new StaticLayout(text, textPaint, itemWidth, LayoutAlignment.ALIGN_CENTER, 1, 0, true);
                        canvas.save();
                        canvas.translate(left + width / 2, height / 2 + top - textheight / 2);
                        staticLayout.draw(canvas);
                        canvas.restore();
                        // canvas.drawText(text, left + width / 2, height / 2 + top + 7 - delta / 2, textpaint);
                    }
                }
            }
        } catch (error) {
            console.error(error, error.stack);
        }
    }
}
