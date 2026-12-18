<script context="module" lang="ts">
    export interface StyleVariant {
        id: string;
        name: string;
        /** `<package>~<project>`, what setMapStyle takes */
        style: string;
        /** set for a Massif project: the `variant` style parameter, switched without a reload */
        variant?: string;
        icon: string;
        swatch: [string, string];
        iconColor: string;
        /** a rendered square of the style, shown instead of the swatch */
        preview?: string;
        selected?: boolean;
    }
    export interface StyleFamily {
        id: string;
        name: string;
        subtitle: string;
        variants: StyleVariant[];
    }
</script>

<script lang="ts">
    // The style picker, in the shared `SettingsSheet`: a header, then one list: the Massif settings as filter chips (each opens a menu
    // of its values), and a card per family of styles with its variants side by side.
    import { closeBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte';
    import { Template } from '@nativescript-community/svelte-native/components';
    import { HorizontalPosition, VerticalPosition } from '@nativescript-community/ui-popover';
    import { showError } from '@shared/utils/showError';
    import Chip from '~/components/ui/Chip.svelte';
    import SettingsSheet from '~/components/ui/SettingsSheet.svelte';
    import { sheetListPadding } from '~/components/ui/metrics';
    import { lc } from '~/helpers/locale';
    import { colors, fontScaleMaxed, fonts, screenHeightDips, windowInset } from '~/variables';
    import { MASSIF_ICON_FONTS, MASSIF_RANKINGS, type MassifIconFont, type MassifRanking, isMassifStyle, massifIconFont, massifLook, rankingFor } from '~/utils/massif';
    import { nutiProps } from '~/stores/mapStore';
    import { showActionMenu } from '~/utils/ui';
    $: ({ colorOnSurface, colorOutlineSoft, colorPrimary } = $colors);

    export let families: StyleFamily[] = [];
    export let current: { style: string; variant?: string } = null;
    /** applies the variant on the map; the sheet stays open, it closes on a tap outside */
    export let onSelect: (family: StyleFamily, variant: StyleVariant) => void;
    /** the POI ranking of the current Massif look, a style parameter too */
    export let onRanking: (ranking: MassifRanking) => void = null;
    /** the icon font Massif draws POIs with, on the map and in the app: a new decoder */
    export let onIconFont: (font: MassifIconFont) => void = null;

    const PREVIEW = 52;
    const CARD_WIDTH = PREVIEW + 10;
    // preview, variant name, air
    const CARD_HEIGHT = PREVIEW + 14 + 24;
    // the family label over its card
    const LABEL_HEIGHT = 44;
    const HEADER_HEIGHT = 52;
    const CHIPS_HEIGHT = 68;

    function isCurrent(variant: StyleVariant, current) {
        return !!current && current.style === variant.style && (!variant.variant || variant.variant === (current.variant || 'streets'));
    }
    $: currentName = families.flatMap((family) => family.variants.map((variant) => ({ family, variant }))).find(({ variant }) => isCurrent(variant, current));
    // the selection lives in the items: a template does not re-render when `current` alone changes
    $: rows = families.map((family) => ({ ...family, type: 'family', variants: family.variants.map((variant) => ({ ...variant, selected: isCurrent(variant, current) })) }));

    $: isMassif = isMassifStyle(current?.style);
    $: ranking = isMassif ? rankingFor(massifLook(current.style, current.variant)) : null;
    function selectRanking(value: MassifRanking) {
        ranking = value;
        onRanking?.(value);
    }

    function selectIconFont(value: MassifIconFont) {
        if (value !== $massifIconFont) {
            onIconFont?.(value);
        }
    }

    // Massif's `poiStyle`: unset (the project's own: plain on the OSM look, badges elsewhere), badge or plain
    const POI_STYLES = ['default', 'fill', 'icononly'] as const;
    const poiStyleStore = nutiProps.getStore('poiStyle');
    $: poiStyle = $poiStyleStore === true ? 'icononly' : $poiStyleStore === false ? 'fill' : 'default';
    function selectPoiStyle(value: (typeof POI_STYLES)[number]) {
        nutiProps.poiStyle = value === 'default' ? null : value === 'icononly';
    }

    // the Massif settings over the style list: one chip each showing its value, the values in a menu
    interface ChipMenu {
        label: string;
        icon: string;
        values: readonly string[];
        selected: string;
        text: (value: string) => string;
        select: (value: string) => void;
    }
    let chipMenus: ChipMenu[];
    $: chipMenus = isMassif
        ? ([
              onRanking && { label: lc('poi_ranking'), icon: 'ph-sort-ascending', values: MASSIF_RANKINGS, selected: ranking, text: (value) => lc('ranking_' + value), select: selectRanking },
              { label: lc('poi_icons'), icon: 'ph-map-pin', values: POI_STYLES, selected: poiStyle, text: (value) => lc('poi_style_' + value), select: selectPoiStyle },
              onIconFont && {
                  label: lc('icon_font'),
                  icon: 'ph-text-aa',
                  values: MASSIF_ICON_FONTS,
                  selected: $massifIconFont,
                  text: (value) => lc('icon_font_' + value),
                  select: selectIconFont
              }
          ].filter(Boolean) as ChipMenu[])
        : [];
    $: items = [...(chipMenus.length ? [{ type: 'chips', menus: chipMenus }] : []), ...rows];
    $: heightRatio = Math.min(0.75, (HEADER_HEIGHT + (chipMenus.length ? CHIPS_HEIGHT : 0) + (rows.length * (LABEL_HEIGHT + CARD_HEIGHT) + 30) * $fontScaleMaxed) / screenHeightDips);

    async function showChipMenu(menu: ChipMenu, event) {
        try {
            const option = await showActionMenu(
                { title: menu.label, icon: menu.icon, actions: menu.values.map((value) => ({ id: value, name: menu.text(value), checked: value === menu.selected })) },
                { anchor: event.object, vertPos: VerticalPosition.BELOW, horizPos: HorizontalPosition.ALIGN_LEFT }
            );
            if (option) {
                menu.select(option.id);
            }
        } catch (error) {
            showError(error);
        }
    }

    function select(family: StyleFamily, variant: StyleVariant) {
        current = { style: variant.style, variant: variant.variant };
        onSelect?.(family, variant);
    }

    function itemTemplateSelector(item: { type: string }) {
        return item.type;
    }
</script>

<SettingsSheet
    let:scrollBar
    {heightRatio}
    icon="ph-map-trifold"
    onClose={() => closeBottomSheet()}
    subtitle={currentName ? `${currentName.family.name} · ${currentName.variant.name}` : null}
    title={lc('select_style')}
    {...$$restProps}>
    <collectionview id="collectionView" {itemTemplateSelector} {items} use:scrollBar paddingBottom={sheetListPadding($windowInset.bottom)} ios:contentInsetAdjustmentBehavior={2}>
        <Template key="chips" let:item>
            <wraplayout padding="10 16 4 16">
                {#each item.menus as menu}
                    <Chip icon={menu.icon} label={menu.text(menu.selected)} onTap={(event) => showChipMenu(menu, event)} />
                {/each}
            </wraplayout>
        </Template>
        <Template key="family" let:item={family}>
            <stacklayout>
                <label class="ui-sheet-label" lineBreak="end" maxLines={1}>
                    <span text={family.name} />
                    <span fontWeight="normal" text={family.subtitle ? '  ' + family.subtitle : ''} />
                </label>
                <gridlayout class="ui-sheet-row only" height={CARD_HEIGHT * $fontScaleMaxed}>
                    <collectionview colWidth={CARD_WIDTH * $fontScaleMaxed} items={family.variants} orientation="horizontal" paddingLeft={8} paddingRight={8}>
                        <Template let:item={variant}>
                            <gridlayout padding="10 5 0 5" rows={`${PREVIEW},auto`} on:tap={() => select(family, variant)}>
                                <gridlayout
                                    backgroundColor={variant.swatch[0]}
                                    borderColor={variant.selected ? colorPrimary : colorOutlineSoft}
                                    borderRadius={12}
                                    borderWidth={variant.selected ? 2.5 : 1}
                                    height={PREVIEW}
                                    width={PREVIEW}
                                >
                                    {#if variant.preview}
                                        <image borderRadius={11} src={variant.preview} stretch="aspectFill" />
                                    {:else}
                                        <label color={variant.iconColor} fontFamily={$fonts.mdi} fontSize={22} horizontalAlignment="center" text={variant.icon} verticalAlignment="middle" />
                                    {/if}
                                </gridlayout>
                                <label
                                    color={variant.selected ? colorPrimary : colorOnSurface}
                                    fontSize={11}
                                    fontWeight={variant.selected ? 'bold' : 'normal'}
                                    lineBreak="end"
                                    maxLines={1}
                                    row={1}
                                    text={variant.name}
                                    textAlignment="center"
                                />
                            </gridlayout>
                        </Template>
                    </collectionview>
                </gridlayout>
            </stacklayout>
        </Template>
    </collectionview>
</SettingsSheet>
