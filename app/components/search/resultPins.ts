import { Align, Canvas, Join, Paint, Path, Style } from '@nativescript-community/ui-canvas';
import type { MassifLayer, MassifObject, MassifSource } from '@nativescript-community/ui-massifmaps/api';
import { Color, ImageSource, knownFolders, path } from '@nativescript/core';
import { isEInk } from '~/helpers/theme';
import { formatter } from '~/mapModules/ItemFormatter';
import { getMapContext } from '~/mapModules/MapModule';
import { toPosition } from '~/utils/geo';
import { colors } from '~/variables';
import { get } from 'svelte/store';
import type { ResultItem } from './placeCardContent';

/** pixels of the generated bitmap: square, with the tip of the pin on the bottom edge (the marker's anchor) */
const PIN_BITMAP_SIZE = 128;
/** the size of a pin on the map, in dp: the one of the page shown is bigger */
const PIN_SIZE = 34;
const SELECTED_PIN_SIZE = 46;

/** The glyph of a place: its own icon, else the one its kind has in the map style. */
export function itemGlyph(item: ResultItem): { icon: string; fontFamily: string } {
    const own = item.properties?.icon || item.icon || item.style?.icon;
    return own ? { icon: own, fontFamily: item.properties?.fontFamily || 'osm' } : formatter.getItemIcon(item);
}

interface PinLook {
    fill: string;
    glyph: string;
    /** the line around the pin */
    outline: string;
    /** the ring of the selected one, which stands it off whatever is under it */
    ring: string;
}

// a white pin with an accent glyph for the places, the accent one for the place shown: black and white on e-ink
function pinLook(selected: boolean): PinLook {
    const { colorPrimary } = get(colors);
    if (isEInk) {
        return selected ? { fill: '#000000', glyph: '#ffffff', outline: '#000000', ring: '#ffffff' } : { fill: '#ffffff', glyph: '#000000', outline: '#000000', ring: null };
    }
    return selected ? { fill: colorPrimary, glyph: '#ffffff', outline: '#59000000', ring: '#ffffff' } : { fill: '#ffffff', glyph: colorPrimary, outline: colorPrimary, ring: null };
}

const pinUrls: { [key: string]: string } = {};

/** Written to a file and given as a url, like the other markers of the map (see `getUserBitmapUrl`). */
function getPinUrl(icon: string, fontFamily: string, selected: boolean) {
    const look = pinLook(selected);
    const key = [icon, fontFamily, selected, look.fill, look.glyph, look.outline, look.ring].join('|');
    let url = pinUrls[key];
    if (!url) {
        const size = PIN_BITMAP_SIZE;
        const canvas = new Canvas(size, size);
        // the material pin of a 24 box (head centre 12,9, radius 7, tip 12,22), scaled to fill the bitmap
        const scale = 5.1;
        const tipY = size - 4;
        const toX = (value: number) => size / 2 + (value - 12) * scale;
        const toY = (value: number) => tipY + (value - 22) * scale;
        const pin = new Path();
        pin.moveTo(toX(12), toY(2));
        pin.cubicTo(toX(8.13), toY(2), toX(5), toY(5.13), toX(5), toY(9));
        pin.cubicTo(toX(5), toY(14.25), toX(12), toY(22), toX(12), toY(22));
        pin.cubicTo(toX(12), toY(22), toX(19), toY(14.25), toX(19), toY(9));
        pin.cubicTo(toX(19), toY(5.13), toX(15.87), toY(2), toX(12), toY(2));
        pin.close();

        const paint = new Paint();
        paint.setAntiAlias(true);
        paint.setStyle(Style.STROKE);
        paint.setStrokeJoin(Join.ROUND);
        if (look.ring) {
            // the dark line outside the ring keeps it visible on a light map
            paint.setStrokeWidth(15);
            paint.setColor(look.outline);
            canvas.drawPath(pin, paint);
            paint.setStrokeWidth(11);
            paint.setColor(look.ring);
            canvas.drawPath(pin, paint);
        }
        paint.setStyle(Style.FILL);
        paint.setColor(look.fill);
        canvas.drawPath(pin, paint);
        if (!look.ring) {
            paint.setStyle(Style.STROKE);
            paint.setStrokeWidth(5);
            paint.setColor(look.outline);
            canvas.drawPath(pin, paint);
        }

        if (icon) {
            paint.setStyle(Style.FILL);
            paint.setColor(look.glyph);
            paint.setTextAlign(Align.CENTER);
            paint.setFontFamily(fontFamily);
            paint.setTextSize(44);
            const metrics = paint.getFontMetrics();
            canvas.drawText(icon, toX(12), toY(9) - (metrics.ascent + metrics.descent) / 2, paint);
        }

        const filePath = path.join(
            knownFolders.temp().path,
            `resultPin.${selected ? 'selected' : 'place'}.${fontFamily}.${icon.codePointAt(0) ?? 0}.${new Color(look.fill).hex.slice(1)}.${new Color(look.glyph).hex.slice(1)}.png`
        );
        new ImageSource(canvas.getImage()).saveToFile(filePath, 'png');
        url = `file://${filePath}`;
        pinUrls[key] = url;
    }
    return url;
}

function pinStyle(item: ResultItem, selected: boolean) {
    const { icon, fontFamily } = itemGlyph(item);
    return {
        type: 'marker' as const,
        size: selected ? SELECTED_PIN_SIZE : PIN_SIZE,
        bitmap: { type: 'url' as const, url: getPinUrl(icon ?? '', fontFamily, selected) },
        // every place stays, however close: the page shown is not hidden under a neighbour
        causesOverlap: false,
        hideIfOverlapped: false,
        placementPriority: selected ? 10 : 0,
        scalingMode: 'BILLBOARD_SCALING_CONST_SCREEN_SIZE' as const
    };
}

/** The places of the results as pins on the map, each with the icon of its kind. The page shown is the big accent one. */
export class ResultPins {
    private source: MassifSource<'massif::LocalVectorDataSource'>;
    private layer: MassifLayer<'massif::VectorLayer'>;
    private markers: MassifObject<'massif::Marker'>[] = [];
    private styles = new Map<string, MassifObject<'massif::MarkerStyle'>>();
    private items: ResultItem[] = [];
    private selectedIndex = -1;
    /** ids are unique to the map: a new set of results never reuses one */
    private generation = 0;

    show(items: ResultItem[], selectedIndex: number) {
        const mapContext = getMapContext();
        const map = mapContext.getMap();
        this.clear();
        if (!this.source) {
            this.source = map.source('source.search', { type: 'local', projection: { type: 'EPSG:4326' } });
            this.layer = map.buildLayer('layer.search', { type: 'elements', source: this.source.id });
            this.layer.onElementClick((event) => {
                event.consumed = mapContext.vectorElementClicked(mapContext.elementClickData(event));
            });
            mapContext.addLayer(this.layer, 'search');
        }
        this.generation++;
        this.items = items;
        this.selectedIndex = selectedIndex;
        this.markers = items.map((item, index) => {
            const marker = map.object('element', `element.search.${this.generation}.${index}`, {
                type: 'marker',
                position: toPosition({ lat: item.geometry.coordinates[1], lon: item.geometry.coordinates[0] }),
                style: pinStyle(item, index === selectedIndex),
                // the click handlers read the element, which must say something
                metaData: { searchResult: String(index) }
            });
            this.source.call('add', marker.handle);
            return marker;
        });
    }

    /** the pin of this page becomes the big one, the previous one a place again */
    select(index: number) {
        if (index === this.selectedIndex) {
            return;
        }
        const previous = this.selectedIndex;
        this.selectedIndex = index;
        [previous, index].forEach((pinIndex) => {
            const item = this.items[pinIndex];
            if (item && this.markers[pinIndex]) {
                this.markers[pinIndex].set('style', this.styleObject(item, pinIndex === index).handle);
            }
        });
    }

    clear() {
        this.source?.call('clear');
        this.markers.forEach((marker) => marker.destroy());
        this.styles.forEach((style) => style.destroy());
        this.markers = [];
        this.styles.clear();
        this.items = [];
        this.selectedIndex = -1;
    }

    /** the whole layer goes with the results: it is rebuilt by the next ones */
    dispose() {
        this.clear();
        if (this.layer) {
            getMapContext().removeLayer(this.layer, 'search');
            this.layer.destroy();
            this.layer = null;
        }
        this.source = null;
    }

    private styleObject(item: ResultItem, selected: boolean) {
        const { icon, fontFamily } = itemGlyph(item);
        const key = `${icon}|${fontFamily}|${selected}`;
        let style = this.styles.get(key);
        if (!style) {
            style = getMapContext().getMap().object('elementstyle', `elementstyle.search.${this.generation}.${this.styles.size}`, pinStyle(item, selected));
            this.styles.set(key, style);
        }
        return style;
    }
}
