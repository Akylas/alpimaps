<script lang="ts">
    // The title block of the item sheet (v8): the title, then one line led by the item's small symbol: its kind and altitude for a
    // place, its activity and area for a route (the waymark drawn small when it has one). The route's costing options or the open
    // state close the line. The rows of a list keep drawing their own text, see BottomSheetInfoView.
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import type { Label, View } from '@nativescript/core';
    import { type Canvas, type CanvasView, Paint } from '@nativescript-community/ui-canvas';
    import { convertElevation } from '~/helpers/formatter';
    import { onMapLanguageChanged } from '~/helpers/locale';
    import { formatter } from '~/mapModules/ItemFormatter';
    import type { IItem as Item } from '~/models/Item';
    import { valhallaSettingColor, valhallaSettingIcon } from '~/utils/routing';
    import { colors, fontScaleMaxed, fonts, screenWidthDips } from '~/variables';
    import SymbolShape from '../common/SymbolShape';
    import { activityIcon } from '../items/itemsListRows';
    import OpenStateChip from '../items/OpenStateChip.svelte';
    import { fitTitle } from './itemSheetTitle';

    export let item: Item;
    /** the open state at the end of the line, for a place */
    export let hoursChip = false;
    /** the height the block takes once laid out: a long title takes a second line */
    export let blockHeight = 0;

    const SYMBOL_WIDTH = 22;
    const SYMBOL_HEIGHT = 16;
    const TITLE_MAX_SIZE = 21;
    const TITLE_MIN_SIZE = 15;
    // the paddings of `.info-header` and the margin of `.info-subline`
    const HEADER_SIDES = 32;
    const HEADER_TOP = 22;
    const SUBLINE_MARGIN = 2;
    // the title as the label draws it (semibold), measured: the words are not as wide as a letter count says
    const titlePaint = new Paint();
    titlePaint.setFontWeight('600');
    function measureTitle(text: string, fontSize: number) {
        titlePaint.setTextSize(fontSize);
        return titlePaint.measureText(text) * $fontScaleMaxed;
    }

    $: ({ colorOnSurface, colorOnSurfaceVariant } = $colors);

    let itemIcon: string = null;
    let itemIconFontFamily: string = null;
    let title: string = null;
    let subtitle: string = null;
    let hasSymbol = false;
    let symbolCanvas: NativeViewElementNode<CanvasView>;
    let symbolColor: string = null;
    let symbol: string = null;

    function updateItem(it: Item = item, lang?: string) {
        if (!it) {
            return;
        }
        const props = it.properties;
        const isRoute = !!it.route;
        if (isRoute && props?.route && (props.route.type === 'pedestrian' || props.route.type === 'bicycle')) {
            itemIconFontFamily = $fonts.ph;
            itemIcon = activityIcon(props.route.type, props.route.subtype);
        } else if (props?.fontFamily) {
            itemIconFontFamily = props.fontFamily;
            itemIcon = props.icon;
        } else {
            ({ fontFamily: itemIconFontFamily, icon: itemIcon } = formatter.getItemIcon(it));
        }
        const name = formatter.getItemName(it, lang);
        title = formatter.getItemTitle(it, lang);
        const elevation = !isRoute && props?.hasOwnProperty('ele') ? convertElevation(props.ele) : null;
        subtitle = [formatter.getItemSubtitle(it, name), elevation].filter(Boolean).join(' · ');
        hasSymbol = isRoute && (props?.layer === 'route' || props?.layer === 'routes');
        symbol = formatter.getSymbol(props);
        symbolColor = props?.color;
        symbolCanvas?.nativeView?.invalidate();
    }
    onMapLanguageChanged((lang) => updateItem(item, lang));
    $: {
        try {
            updateItem(item);
        } catch (error) {
            console.error('updateItem', error, error.stack);
        }
    }

    // what the route was computed with, each in the colour of its setting
    function routeOptions(it: Item, baseColor: string) {
        if (!it?.route?.costing_options) {
            return [];
        }
        const profile = it.properties.route.type;
        const costing = it.route.costing_options[profile] || it.route.costing_options;
        return Object.entries<number>(costing)
            .filter(([key, value]) => valhallaSettingIcon[key] && value > 0)
            .map(([key]) => ({ key, icon: valhallaSettingIcon[key], color: valhallaSettingColor(key, profile, costing, baseColor) }));
    }
    $: options = routeOptions(item, colorOnSurfaceVariant);

    // the label's width once laid out, the screen's until then
    let titleWidth = screenWidthDips - HEADER_SIDES;
    let titleLabel: NativeViewElementNode<Label>;
    let sublineView: NativeViewElementNode<View>;
    let titleHeight = 0;
    let sublineHeight = 0;
    $: titleFit = fitTitle(title ?? '', titleWidth, measureTitle, { maxSize: TITLE_MAX_SIZE, minSize: TITLE_MIN_SIZE });
    function reportHeight() {
        const height = Math.ceil(HEADER_TOP + titleHeight + (sublineHeight > 0 ? SUBLINE_MARGIN + sublineHeight : 0));
        if (titleHeight > 0) {
            // out of the layout pass: the sheet lays out again with it
            setTimeout(() => (blockHeight = height));
        }
    }
    function onTitleLayout() {
        ({ width: titleWidth, height: titleHeight } = titleLabel.nativeView.getActualSize());
        reportHeight();
    }
    function onSublineLayout() {
        sublineHeight = sublineView.nativeView.getActualSize().height;
        reportHeight();
    }

    function onSymbolDraw({ canvas }: { canvas: Canvas }) {
        SymbolShape.drawSymbolOnCanvas(canvas, {
            width: SYMBOL_WIDTH,
            height: SYMBOL_HEIGHT,
            left: 0,
            top: 0,
            color: symbolColor || colorOnSurface,
            symbol,
            scale: $fontScaleMaxed,
            maxFontSize: 12
        });
    }
</script>

<gridlayout class="info-header" columns="*,auto" rows="auto,auto" {...$$restProps} on:tap on:longPress>
    <label bind:this={titleLabel} class="info-title" colSpan={2} fontSize={titleFit.fontSize} lineBreak="end" maxLines={titleFit.lines} text={title} on:layoutChanged={onTitleLayout} />
    <gridlayout bind:this={sublineView} class="info-subline" columns="auto,*" row={1} visibility={subtitle || itemIcon ? 'visible' : 'collapse'} on:layoutChanged={onSublineLayout}>
        {#if hasSymbol}
            <canvasview bind:this={symbolCanvas} class="info-symbol" height={SYMBOL_HEIGHT} width={SYMBOL_WIDTH} on:draw={onSymbolDraw} />
        {:else if itemIcon}
            <label class="info-subicon" fontFamily={itemIconFontFamily} text={itemIcon} />
        {/if}
        <label class="info-subtitle" col={1} lineBreak="end" maxLines={1} selectable={true} text={subtitle} />
    </gridlayout>
    {#if hoursChip}
        <OpenStateChip col={1} horizontalAlignment="right" {item} marginLeft={8} row={1} verticalAlignment="middle" on:fetch />
    {:else if options.length}
        <stacklayout class="info-options" col={1} orientation="horizontal" row={1} verticalAlignment="middle">
            {#each options as option (option.key)}
                <label class="info-option" color={option.color} fontFamily={$fonts.ph} text={option.icon} />
            {/each}
        </stacklayout>
    {/if}
    <slot name="above" />
</gridlayout>
