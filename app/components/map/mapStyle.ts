import { showSettingsSheet } from '~/components/ui/sheetOptions';
import { ApplicationSettings, File } from '@nativescript/core';
import { Folder } from '@nativescript/core/file-system';
import { showError } from '@shared/utils/showError';
import { onLanguageChanged, onMapLanguageChanged } from '~/helpers/locale';
import type { MapContext, MapDecoder } from '~/mapModules/MapModule';
import { packageService } from '~/services/PackageService';
import { innerNutiProps, nutiProps, styleParameterKeys, styleParameterValues } from '~/stores/mapStore';
import { legendVersion } from '~/stores/legendStore';
import {
    MASSIF_PACKAGE,
    MASSIF_VARIANTS,
    type MassifIconFont,
    VARIANT_PARAMETER_KEYS,
    einkColorParameters,
    iconFontParameters,
    innerStyleFor,
    isMassifStyle,
    massifIconFont,
    massifLook,
    massifVariant,
    rankingFor,
    rankingParameters,
    setRankingFor,
    variantParameters
} from '~/utils/massif';
import type { MassifRanking } from '~/utils/massif';
import { listStyleFamilies } from './styleFamilies';
import type { StyleFamily, StyleVariant } from './styleFamilies';

// Alpimaps OSM over Massif: a folder while developing, massif.zip in release (styleSpec picks)
// a fresh install opens on the Massif project's Outdoor variant
export const DEFAULT_STYLE = `${MASSIF_PACKAGE}~${MASSIF_PACKAGE}`;
export const DEFAULT_VARIANT = 'outdoor';

/** The map's vector style: which one is loaded, its parameters and variant, and the language it draws in. */
export function createMapStyle(mapContext: MapContext) {
    let currentLayerStyle: string;
    let vectorTileDecoder: MapDecoder;
    let currentLanguage = ApplicationSettings.getString('map_language', ApplicationSettings.getString('language', 'en'));

    nutiProps.on('change', (event: any) => {
        // console.log('nutichange', event.key, event.nutiValue);
        if (event.nutiValue == null) {
            // reset to the style: its own value, then a Massif variant's, which the reset key may carry
            if (styleDefaults[event.key] != null) {
                setStyleParameter(event.key, styleDefaults[event.key]);
            }
            if (isMassifStyle(currentLayerStyle)) {
                vectorTileDecoder?.call('setStyleParameters', massifParameters(currentLayerStyle, mapStyleVariant(currentLayerStyle)));
            }
        } else {
            const value = styleValue(event.key, event.nutiValue);
            if (value != null) {
                setStyleParameter(event.key, value);
            }
        }
        if (event.key === 'travel_mode' || event.key === 'oneway_emphasis') {
            applyOnewayEmphasis();
        }
        if (event.key === 'eink_color') {
            vectorTileDecoder?.call('setStyleParameters', einkColorParameters(event.nutiValue === '1'));
            syncInnerStyle(currentLayerStyle, mapStyleVariant(currentLayerStyle));
        }
        styleParametersChanged();
    });
    innerNutiProps.on('change', (event: any) => {
        setStyleParameter(event.key, event.nutiValue, mapContext.innerDecoder);
    });

    /** The user's one-way arrow emphasis, for the bike's arrows (app-rules.mss); Massif's own follow it, or are hidden in bike mode (`styleValue`). */
    function applyOnewayEmphasis() {
        const emphasis = nutiProps.getNutiValue('oneway_emphasis');
        if (emphasis != null) {
            setStyleParameter('app_oneway_emphasis', emphasis);
            setStyleParameter('oneway_emphasis', styleValue('oneway_emphasis', emphasis));
        }
    }

    function setStyleParameter(key: string, value: string | number, decoder?) {
        decoder = decoder || mapContext.mapDecoder;
        // DEV_LOG && console.log('setStyleParameter', key, value);
        decoder?.call('setStyleParameter', key, value + '');
    }

    function handleNewLanguage(newLang) {
        // DEV_LOG && console.log('handleNewLanguage', newLang);
        currentLanguage = newLang;
        packageService.currentLanguage = newLang;
        setStyleParameter('lang', newLang);
    }
    onLanguageChanged(handleNewLanguage);
    onMapLanguageChanged(handleNewLanguage);

    function setMapStyle(layerStyle: string, force = false) {
        layerStyle = layerStyle.toLowerCase();
        // a variant project (`massif~outdoor`, stored by an earlier build) is the variant row's project at that variant
        const massifProject = isMassifStyle(layerStyle) && layerStyle.split('~')[1];
        if (massifProject && (MASSIF_VARIANTS as readonly string[]).includes(massifProject)) {
            layerStyle = `${MASSIF_PACKAGE}~${MASSIF_PACKAGE}`;
            ApplicationSettings.setString('mapStyleVariant.' + layerStyle, massifProject);
        }
        let mapStyle = layerStyle;
        let mapStyleLayer = 'streets';
        if (layerStyle.indexOf('~') !== -1) {
            const array = layerStyle.split('~');
            mapStyle = array[0];
            mapStyleLayer = array[1];
        }
        DEV_LOG && console.log('setMapStyle', layerStyle, currentLayerStyle, mapStyle, mapStyleLayer, force);
        //  showToast('setMapStyle ' + layerStyle);
        if (layerStyle !== currentLayerStyle || !!force) {
            const isZip = mapStyle.endsWith('.zip');
            const stylePath = mapStyle.startsWith('/') ? mapStyle : `~/assets/styles/${mapStyle}`;
            DEV_LOG && console.log('stylePath', stylePath, isZip, stylePath.startsWith('~/assets/'));
            if (!stylePath.startsWith('~/assets/') && ((isZip && !File.exists(stylePath)) || (!isZip && !Folder.exists(stylePath)))) {
                return setMapStyle(DEFAULT_STYLE, true);
            }
            currentLayerStyle = layerStyle;
            ApplicationSettings.setString('mapStyle', layerStyle);
            try {
                vectorTileDecoder = mapContext.createMapDecoder(mapStyle, mapStyleLayer);
                readStyleDefaults(vectorTileDecoder);
                // the default click filter follows the style family
                mapContext.mapModules.customLayers?.updateClickHandlerLayerFilter();
                const nutiPropsToApply = nutiProps.getKeys().reduce((acc, key) => {
                    const value = styleValue(key, nutiProps.getNutiValue(key));
                    if (value != null) {
                        acc[key] = value;
                    }
                    return acc;
                }, {});
                if (isMassifStyle(layerStyle)) {
                    const variant = mapStyleVariant(layerStyle);
                    Object.assign(nutiPropsToApply, massifParameters(layerStyle, variant));
                    nutiPropsToApply['app_oneway_emphasis'] = nutiProps.getNutiValue('oneway_emphasis');
                    if (innerStyleFor(variant, einkColorOn()) === 'eink') {
                        mapContext.setInnerStyle('eink', mapStyle);
                    }
                }
                if (Object.keys(nutiPropsToApply).length > 0) {
                    //    showToast(JSON.stringify(nutiPropsToApply));
                    vectorTileDecoder.call('setStyleParameters', nutiPropsToApply);
                }
                massifVariant.set(mapStyleVariant(layerStyle));
                styleParametersChanged();
            } catch (error) {
                vectorTileDecoder = null;
                showError(error);
            }

            handleNewLanguage(currentLanguage);
        }
    }

    /** the style's own value of each parameter the app knows, read before the app sets any: what a zoom left unset goes back to */
    let styleDefaults: Record<string, string> = {};
    function readStyleDefaults(decoder) {
        const defaults: Record<string, string> = {};
        for (const key of new Set([...nutiProps.getKeys(), ...VARIANT_PARAMETER_KEYS])) {
            try {
                defaults[key] = decoder.call('getStyleParameter', key);
            } catch (error) {
                // not a parameter of this style
            }
        }
        // the hillshade layer's own max visible zoom is the limit, the style's z16 cut-off would override it
        if (defaults.hillshade_max_zoom != null) {
            defaults.hillshade_max_zoom = '24';
        }
        styleDefaults = defaults;
        styleParameterKeys.set(Object.keys(defaults));
    }
    /** the legend and the map options follow what the style draws with now */
    function styleParametersChanged() {
        const values: Record<string, string> = {};
        Object.keys(styleDefaults).forEach((key) => {
            try {
                values[key] = vectorTileDecoder?.call('getStyleParameter', key);
            } catch (error) {}
        });
        styleParameterValues.set(values);
        legendVersion.update((v) => v + 1);
    }
    type NutiKey = ReturnType<typeof nutiProps.getKeys>[number];
    const isNutiKey = (key: string): key is NutiKey => nutiProps.getKeys().includes(key as NutiKey);
    /** a zoom parameter at -1 is unset: the style's own value, not zoom -1 */
    function styleValue(key: string, value: string) {
        if (value === '-1' && isNutiKey(key) && nutiProps.getProps(key)?.settingsOptionsType === 'zoom') {
            return styleDefaults[key] ?? null;
        }
        // a bike has its own arrows (app-rules.mss): none of Massif's layers is gated on 3, so they are not drawn
        if (key === 'oneway_emphasis' && value != null && nutiProps.getNutiValue('travel_mode') === '1') {
            return '3';
        }
        return value;
    }

    // a Massif project draws every variant and every POI ranking: style parameters, stored per project
    function mapStyleVariant(layerStyle: string) {
        return isMassifStyle(layerStyle) && layerStyle.split('~')[1] === MASSIF_PACKAGE ? ApplicationSettings.getString('mapStyleVariant.' + layerStyle, null) : null;
    }
    /** the variant project's own parameters, under the user's settings, then the variant and the ranking */
    function massifParameters(layerStyle: string, variant: string) {
        const params: Record<string, string> = {};
        VARIANT_PARAMETER_KEYS.forEach((key) => {
            if (styleDefaults[key] != null) {
                params[key] = styleValue(key, isNutiKey(key) ? nutiProps.getNutiValue(key) : null) ?? styleDefaults[key];
            }
        });
        const overrides = variantParameters(variant);
        Object.keys(overrides).forEach((key) => {
            if (!isNutiKey(key) || !ApplicationSettings.hasKey(nutiProps.getKey(key))) {
                params[key] = overrides[key];
            }
        });
        Object.assign(params, rankingParameters(rankingFor(massifLook(layerStyle, variant))), iconFontParameters(), einkColorParameters(einkColorOn()));
        if (variant) {
            params['variant'] = variant;
        }
        return params;
    }
    function setMapStyleVariant(layerStyle: string, variant: string) {
        ApplicationSettings.setString('mapStyleVariant.' + layerStyle, variant);
        if (layerStyle !== currentLayerStyle) {
            return setMapStyle(layerStyle, true);
        }
        // same decoder, a few parameters: a re-decode, not a new style
        vectorTileDecoder?.call('setStyleParameters', massifParameters(layerStyle, variant));
        massifVariant.set(variant);
        syncInnerStyle(layerStyle, variant);
        styleParametersChanged();
    }
    function einkColorOn() {
        return nutiProps.getNutiValue('eink_color') === '1';
    }
    function syncInnerStyle(layerStyle: string, variant: string) {
        const innerStyle = innerStyleFor(variant, einkColorOn());
        if (ApplicationSettings.getString('innerStyle') !== innerStyle) {
            mapContext.setInnerStyle(innerStyle, layerStyle.split('~')[0]);
        }
    }
    /** the map loads its icon font with the decoder: a new one */
    function setMassifIconFont(font: MassifIconFont) {
        massifIconFont.set(font);
        setMapStyle(currentLayerStyle, true);
    }
    function setMapStyleRanking(ranking: MassifRanking) {
        setRankingFor(massifLook(currentLayerStyle, mapStyleVariant(currentLayerStyle)), ranking);
        vectorTileDecoder?.call('setStyleParameters', rankingParameters(ranking));
        legendVersion.update((v) => v + 1);
    }

    async function selectStyle() {
        try {
            const families = await listStyleFamilies();
            const StylePicker = (await import('./StylePicker.svelte')).default;
            await showSettingsSheet({
                view: StylePicker,
                // opens at the chips and a family or two, drags up to the whole list
                detents: [280, 'content'],
                skipCollapsedState: undefined,
                trackingScrollView: 'collectionView',
                disableDimBackground: true,
                dismissOnBackgroundTap: true,
                props: {
                    families,
                    current: { style: currentLayerStyle, variant: mapStyleVariant(currentLayerStyle) },
                    onSelect: (family: StyleFamily, variant: StyleVariant) => {
                        if (variant.variant) {
                            setMapStyleVariant(variant.style.toLowerCase(), variant.variant);
                        } else {
                            setMapStyle(variant.style, true);
                        }
                    },
                    onRanking: setMapStyleRanking,
                    onIconFont: setMassifIconFont
                }
            });
        } catch (error) {
            showError(error);
        }
    }

    return {
        get currentLayerStyle() {
            return currentLayerStyle;
        },
        get currentLanguage() {
            return currentLanguage;
        },
        einkColorOn,
        selectStyle,
        setMapStyle
    };
}
