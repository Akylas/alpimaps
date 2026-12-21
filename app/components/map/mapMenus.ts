import { share } from '@akylas/nativescript-app-utils/share';
import { isSensorAvailable } from '@nativescript-community/sensors';
import type { MassifMap } from '@nativescript-community/ui-massifmaps/api';
import { openFilePicker } from '@nativescript-community/ui-document-picker';
import { prompt } from '@nativescript-community/ui-dialogs';
import { HorizontalPosition, VerticalPosition } from '@nativescript-community/ui-popover';
import { closePopover, showPopover } from '@nativescript-community/ui-popover/svelte';
import { File, Utils } from '@nativescript/core';
import { Screen } from '@nativescript/core/platform';
import { Sentry } from '@shared/utils/sentry';
import { tryCatchFunction } from '@shared/utils/ui';
import { type Readable, get } from 'svelte/store';
import { showSettingsSheet } from '~/components/ui/sheetOptions';
import { featureRows } from '~/components/map/mainMenuState';
import { l, lc } from '~/helpers/locale';
import { forceDarkMode, toggleForceDarkMode } from '~/helpers/theme';
import { getMapContext, handleMapAction } from '~/mapModules/MapModule';
import type { MapMenuItem } from '~/mapModules/mapFeatures';
import { keepScreenAwake } from '~/mapModules/features/screenAwake';
import { networkService } from '~/services/NetworkService';
import { showLegend } from '~/stores/legendStore';
import { hideLoading, showLoading, showPopoverMenu, showSnack } from '~/utils/ui';
import { fonts } from '../../variables';

export interface MapMenusDeps {
    getMap(): MassifMap;
    getLocationInfoPanel(): { isLocationInfoShown(): boolean; switchLocationInfo(): void };
    getCustomLayersModule(): { hasLocalData: boolean };
    selectStyle(): Promise<unknown>;
    mainMenuItems: Readable<MapMenuItem[]>;
    overflowMenuItems: Readable<MapMenuItem[]>;
}

/** The main menu, the overflow menu of the side buttons, the map options sheet and what their entries run. */
export function createMapMenus({ getCustomLayersModule, getLocationInfoPanel, getMap, mainMenuItems, overflowMenuItems, selectStyle }: MapMenusDeps) {
    function switchLocationInfo() {
        getLocationInfoPanel().switchLocationInfo();
    }

    async function shareScreenshot() {
        const image = await getMap().capture(true);
        return share({
            image
        });
    }

    const showMapMenu = tryCatchFunction(
        async (event) => {
            // whatever the registered features contribute lands in its section — see ~/mapModules/features/
            const items = get(mainMenuItems);
            const MainMenu = (await import('~/components/map/MainMenu.svelte')).default;
            // on iOS we need to wait or if onClose shows an alert dialog it wont work
            const closeAndRun = async (result) => {
                await closePopover();
                return onClose(result);
            };

            await showPopover({
                view: MainMenu,
                anchor: event.object,
                vertPos: VerticalPosition.BELOW,
                horizPos: HorizontalPosition.ALIGN_RIGHT,
                props: {
                    // a switch closes the menu, then applies
                    toggles: [
                        { id: 'dark_mode', icon: 'ph-circle-half', title: lc('dark'), selected: get(forceDarkMode) },
                        { id: 'offline_mode', icon: 'ph-wifi-slash', title: lc('menu_tile_offline'), selected: networkService.forcedOffline },
                        { id: 'legend', icon: 'ph-list-bullets', title: lc('menu_tile_legend'), selected: get(showLegend) },
                        { id: 'location_info', icon: 'ph-speedometer', title: lc('menu_tile_speed'), selected: getLocationInfoPanel().isLocationInfoShown() }
                    ],
                    tools: [
                        { title: lc('compass'), id: 'compass', icon: 'ph-compass' },
                        ...(isSensorAvailable('barometer') ? [{ title: lc('altimeter'), id: 'altimeter', icon: 'ph-mountains' }] : []),
                        { title: lc('astronomy'), id: 'astronomy', icon: 'ph-moon-stars' },
                        { title: lc('menu_tile_screenshot'), id: 'share_screenshot', icon: 'ph-camera' },
                        ...(__ANDROID__ ? [{ title: lc('menu_tile_satellites'), id: 'gps_status', icon: 'ph-broadcast' }] : []),
                        ...featureRows(items, 'tools')
                    ],
                    rows: [
                        { title: lc('menu_map_options'), id: 'map_options', icon: 'ph-sliders-horizontal' },
                        ...(getCustomLayersModule().hasLocalData ? [{ title: lc('menu_map_style'), id: 'select_style', icon: 'ph-stack' }] : []),
                        ...featureRows(items, 'map'),
                        { title: lc('menu_import_data'), id: 'import', icon: 'ph-download-simple' },
                        ...featureRows(items, 'data'),
                        ...featureRows(items, 'app')
                    ],
                    onToggle: (toggle) => {
                        switch (toggle.id) {
                            case 'dark_mode':
                                toggleForceDarkMode();
                                break;
                            case 'legend':
                                showLegend.set(toggle.selected);
                                break;
                            case 'location_info':
                                switchLocationInfo();
                                break;
                            default:
                                networkService.forcedOffline = toggle.selected;
                        }
                    },
                    onSelect: tryCatchFunction(closeAndRun, undefined, hideLoading),
                    onLongPress: tryCatchFunction(async (result) => {
                        if (result) {
                            await get(mainMenuItems).find((item) => item.id === result.id)?.onLongPress?.();
                        }
                    })
                }
            });
        },
        undefined,
        hideLoading
    );
    const onClose = async (result) => {
        if (result) {
            switch (result.id) {
                case 'select_style':
                    await selectStyle();
                    break;
                case 'map_options':
                    await showMapOptions();
                    break;
                case 'location_info':
                    switchLocationInfo();
                    break;
                case 'share_screenshot':
                    shareScreenshot();
                    break;
                case 'keep_awake':
                    keepScreenAwake.set(!get(keepScreenAwake));
                    break;
                case 'dark_mode':
                    toggleForceDarkMode();
                    break;
                case 'offline_mode':
                    networkService.forcedOffline = !networkService.forcedOffline;
                    break;
                case 'sentry':
                    await sendBugReport();
                    break;
                case 'import': {
                    const result = await openFilePicker({
                        documentTypes: ['com.akylas.gpx'],
                        mimeTypes: ['*/*'],
                        multipleSelection: true,
                        pickerMode: 0
                    });
                    DEV_LOG && console.log('selected', result.files);

                    const geojsonFiles = [];
                    const gpxFiles = [];
                    const files = result.files?.filter((f) => {
                        let filePath = f;
                        if (__ANDROID__) {
                            filePath = akylas.alpi.maps.Utils.Companion.getFileNameSync(Utils.android.getApplicationContext(), f);
                        }
                        if (filePath.match(/(\.gpx)$/i)) {
                            gpxFiles.push(f);
                        } else if (filePath.match(/(\.geojson)$/i)) {
                            geojsonFiles.push(f);
                        }
                    });
                    DEV_LOG && console.log('fil?es', files);
                    if (geojsonFiles?.length || gpxFiles?.length) {
                        showLoading();
                        for (let index = 0; index < geojsonFiles.length; index++) {
                            const filePath = geojsonFiles[index];
                            if (filePath && File.exists(filePath)) {
                                await getMapContext().mapModule('items').importGeoJSONFile(filePath);
                            }
                        }
                        for (let index = 0; index < gpxFiles.length; index++) {
                            const filePath = gpxFiles[index];
                            if (filePath && File.exists(filePath)) {
                                await getMapContext().mapModule('items').importGPXFile(filePath);
                            }
                        }
                    }
                    break;
                }
                default: {
                    const featureItem = get(mainMenuItems).find((item) => item.id === result.id);
                    if (featureItem) {
                        await featureItem.run();
                    } else {
                        await handleMapAction(result.id);
                    }
                    break;
                }
            }
        }
    };
    const showMapOptions = tryCatchFunction(async () => {
        const MapOptions = (await import('~/components/map/MapOptions.svelte')).default;
        // one detent, the height of the view: no peek to drag open before the list scrolls. iOS: the sheet goes under the home indicator
        return showSettingsSheet({
            view: MapOptions,
            detents: ['content'],
            skipCollapsedState: undefined,
            // no dim: the map stays readable while an option changes it, a tap on it closes the sheet
            disableDimBackground: true,
            dismissOnBackgroundTap: true,
            trackingScrollView: 'collectionView'
        });
    });

    async function sendBugReport() {
        if (SENTRY_ENABLED) {
            const result = await prompt({
                title: lc('send_bug_report'),
                message: lc('send_bug_report_desc'),
                okButtonText: l('send'),
                cancelButtonText: l('cancel'),
                autoFocus: true,
                hintText: lc('description'),
                helperText: lc('please_describe_error')
            });
            if (result?.result) {
                Sentry.captureMessage(result.text);
                // flush doesn't work on Android yet: the event is sent on restart
                setTimeout(() => Sentry.flush(0), 1000);
                showSnack({ message: l('bug_report_sent') });
            }
        }
    }


    // outside the reactive statement below, or the linter flags a possible loop
    const overflowButton = {
        text: 'ph-dots-three-vertical',
        fontFamily: get(fonts).ph,
        order: 90,
        onTap: tryCatchFunction(
            async (event) => {
                // entirely fed by the registered features — see ~/mapModules/features/
                const options = get(overflowMenuItems).map(({ color, icon, id, title }) => ({ color, icon, id, title }));

                await showPopoverMenu({
                    options,
                    vertPos: VerticalPosition.BELOW,
                    horizPos: HorizontalPosition.LEFT,
                    anchor: event.object,
                    props: {
                        maxHeight: Screen.mainScreen.heightDIPs - 100
                    },
                    onLongPress: tryCatchFunction(async (result) => {
                        if (result) {
                            await get(overflowMenuItems).find((item) => item.id === result.id)?.onLongPress?.();
                        }
                    }),
                    onClose: async (result) => {
                        if (result) {
                            await get(overflowMenuItems).find((item) => item.id === result.id)?.run();
                        }
                    }
                });
            },
            undefined,
            hideLoading
        )
    };

    return { overflowButton, showMapMenu, showMapOptions };
}
