<script context="module" lang="ts">
    import { share } from '@akylas/nativescript-app-utils/share';
    import { isPermResultAuthorized, request } from '@nativescript-community/perms';
    import { SDK_VERSION } from '@nativescript-community/sentry';
    import { Template } from '@nativescript-community/svelte-native/components';
    import { openFilePicker, pickFolder, saveFile } from '@nativescript-community/ui-document-picker';
    import { showBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte';
    import { alert, confirm, prompt } from '@nativescript-community/ui-dialogs';
    import { TextField } from '@nativescript-community/ui-textfield';
    import { TextView } from '@nativescript-community/ui-textview';
    import { AccessibilityRole, ApplicationSettings, Device, File, Folder, ScrollView, StackLayout, Utils, path } from '@nativescript/core';
    import BaseSettingsPage from '@shared/components/BaseSettingsPage.svelte';
    import { presentInAppSponsorBottomsheet } from '@shared/utils/inapp-purchase';
    import { Sentry, startSentry, stopSentry } from '@shared/utils/sentry';
    import { showError } from '@shared/utils/showError';
    import dayjs from 'dayjs';
    import { GeoHandler } from '~/handlers/GeoHandler';
    import { getLocaleDisplayName, l, lc, onMapLanguageChanged, selectLanguage, selectMapLanguage, slc } from '~/helpers/locale';
    import { showGesturesTutorial } from '~/mapModules/features/gestures';
    import { routeFeatures } from '~/routeFeatures/registry';
    import { getMapContext } from '~/mapModules/MapModule';
    import { onServiceLoaded } from '~/services/BgService.common';
    import { packageService } from '~/services/PackageService';
    import { clearNetworkCache } from '~/services/networkCache';
    import { SETTINGS_ENABLE_CRASH_REPORT } from '~/utils/constants';
    import SettingsRow from '~/components/settings/SettingsRow.svelte';
    import SettingsSegment from '~/components/settings/SettingsSegment.svelte';
    import SettingsSlider from '~/components/settings/SettingsSlider.svelte';
    import { withIcons } from '~/components/settings/settingsIcons';
    import { getSubSettings as buildSubSettings } from '~/components/settings/subSettings';
    import { getDescription, getTitle, itemTemplateSelector } from '~/components/settings/settingsItems';
    import AppBar from '~/components/ui/AppBar.svelte';
    import AppBarItem from '~/components/ui/AppBarItem.svelte';
    import AppPage from '~/components/ui/AppPage.svelte';
    import { isHibreakAvailable } from '~/utils/screen';
    import { panelPopoverStyle, showSettings, showSnack } from '~/utils/ui';
    import { confirmRestartApp, createView, hideLoading, openLink, showLoading } from '~/utils/ui/index.common';
    import { getAndroidRealPath, getItemsDataFolder, moveFileOrFolder, resetItemsDataFolder, setItemsDataFolder } from '~/utils/utils';
    import { pickLocalDataFolder } from '~/mapModules/localData/folder';
    import { colors, fonts } from '~/variables';

    const version = __APP_VERSION__ + ' Build ' + __APP_BUILD_NUMBER__;

    /** the a9 watch needs its screen woken for the gps to keep reporting */
    const isA9Watch = __ANDROID__ && Device.model === 'HLTE556N';
</script>

<script lang="ts">
    let settingsPage: BaseSettingsPage;

    export let title = null;
    export let id = 'settingsPage';
    export let actionBarButtons = [
        { icon: 'res://ph_share_network', id: 'share', label: lc('share') },
        { icon: 'res://ph_github_logo', id: 'github', label: 'GitHub' }
    ];
    export let subSettingsOptions: string = null;
    export let searchable: boolean = null;
    export let options: any[] = null;
    if (!options && subSettingsOptions) {
        options = getSubSettings(subSettingsOptions);
    }

    let refresh: (force?: boolean, filter?: string) => void;
    let geoHandler: GeoHandler;

    // search only makes sense on the root page: a sub page is a handful of rows already
    $: searchEnabled = searchable ?? (!subSettingsOptions && !options);

    const customLayers = getMapContext().mapModule('customLayers');
    onServiceLoaded((handler: GeoHandler) => {
        geoHandler = handler;
        refresh?.();
    });

    function getSubSettings(id: string): any[] {
        return buildSubSettings(id, geoHandler);
    }

    function getAvailableOptions() {
        return (
            options ||
            (
                [
                    {
                        type: 'header',
                        title: lc('donate')
                    },
                    {
                        type: 'sectionheader',
                        title: lc('general')
                    },
                    {
                        id: 'language',
                        asValue: true,
                        icon: 'ph-translate',
                        description: () => getLocaleDisplayName(),
                        title: lc('language')
                    },
                    {
                        id: 'sub_settings',
                        icon: 'ph-palette',
                        title: lc('appearance'),
                        description: lc('appearance_settings'),
                        options: () => getSubSettings('appearance')
                    },
                    {
                        id: 'sub_settings',
                        icon: 'ph-ruler',
                        title: lc('units'),
                        description: lc('units_settings'),
                        options: () => getSubSettings('units')
                    },
                    {
                        id: 'sub_settings',
                        icon: 'ph-cards',
                        title: lc('behavior'),
                        description: lc('behavior_settings'),
                        options: () => getSubSettings('behavior')
                    },
                    {
                        type: 'sectionheader',
                        title: lc('map')
                    },
                    {
                        id: 'map_language',
                        asValue: true,
                        icon: 'ph-globe-hemisphere-west',
                        description: () => getLocaleDisplayName(ApplicationSettings.getString('map_language')),
                        title: lc('map_language')
                    },
                    {
                        id: 'sub_settings',
                        icon: 'ph-database',
                        title: lc('map_data'),
                        description: lc('map_data_settings'),
                        options: () => getSubSettings('map_data')
                    },
                    {
                        id: 'sub_settings',
                        icon: 'ph-cube',
                        title: lc('terrain_3d'),
                        description: lc('terrain_3d_settings'),
                        options: () => getSubSettings('terrain_3d')
                    },
                    {
                        id: 'sub_settings',
                        icon: 'ph-mountains',
                        title: lc('peak_finder'),
                        description: lc('peak_finder_settings'),
                        options: () => getSubSettings('peak_finder')
                    },
                    {
                        id: 'sub_settings',
                        icon: 'ph-map-pin',
                        title: lc('address'),
                        description: lc('address_settings'),
                        options: () => getSubSettings('address')
                    },
                    {
                        id: 'sub_settings',
                        icon: 'ph-key',
                        title: lc('api_keys'),
                        description: lc('api_keys_settings'),
                        options: () => getSubSettings('api_keys')
                    },
                    {
                        type: 'sectionheader',
                        title: lc('routing')
                    },
                    {
                        id: 'sub_settings',
                        icon: 'ph-signpost',
                        title: lc('directions'),
                        description: lc('directions_settings'),
                        options: () => getSubSettings('directions')
                    },
                    {
                        id: 'sub_settings',
                        icon: 'ph-navigation-arrow',
                        title: lc('navigation'),
                        description: lc('navigation_settings'),
                        options: () => getSubSettings('navigation')
                    }
                ] as any[]
            )
                .concat(
                    packageService.offlineRoutingSearchService
                        ? [
                              {
                                  id: 'sub_settings',
                                  icon: 'ph-path',
                                  title: lc('offline_routing'),
                                  description: lc('offline_routing_settings'),
                                  options: () => getSubSettings('valhalla')
                              }
                          ]
                        : []
                )
                .concat([
                    {
                        id: 'sub_settings',
                        icon: 'ph-chart-line',
                        title: lc('route_analysis'),
                        description: lc('route_analysis_settings'),
                        options: () => getSubSettings('route_analysis')
                    },
                    {
                        type: 'sectionheader',
                        title: lc('location')
                    },
                    {
                        id: 'sub_settings',
                        icon: 'ph-crosshair',
                        title: lc('geolocation'),
                        description: lc('geolocation_settings'),
                        options: () => getSubSettings('geolocation')
                    }
                ])
                .concat(
                    isA9Watch
                        ? [
                              {
                                  id: 'sub_settings',
                                  icon: 'ph-watch',
                                  title: lc('a9_settings'),
                                  description: lc('a9_settings_desc'),
                                  options: () => getSubSettings('a9')
                              }
                          ]
                        : []
                )
                .concat(
                    isHibreakAvailable()
                        ? [
                              {
                                  id: 'sub_settings',
                                  icon: 'ph-monitor',
                                  title: lc('hibreak_settings'),
                                  description: lc('hibreak_settings_desc'),
                                  options: () => getSubSettings('hibreak')
                              }
                          ]
                        : []
                )
                .concat([
                    {
                        type: 'sectionheader',
                        title: lc('advanced')
                    }
                ])
                .concat(
                    PLAY_STORE_BUILD
                        ? [
                              {
                                  id: 'sub_settings',
                                  icon: 'ph-bug',
                                  title: lc('debugging'),
                                  description: lc('debugging_settings_desc'),
                                  options: () => getSubSettings('debugging')
                              }
                          ]
                        : []
                )
                .concat([
                    {
                        id: 'gestures',
                        title: lc('gestures_tips'),
                        description: lc('gestures_tips_desc')
                    },
                    {
                        id: 'third_party',
                        title: lc('third_parties'),
                        description: lc('list_used_third_parties')
                    },
                    {
                        id: 'feedback',
                        title: lc('send_feedback')
                    }
                ])
                .concat(
                    PLAY_STORE_BUILD
                        ? [
                              {
                                  id: 'review',
                                  title: lc('review_application')
                              }
                          ]
                        : []
                )
                .concat([
                    {
                        type: 'sectionheader',
                        title: lc('backup_restore')
                    },
                    {
                        id: 'export_settings',
                        title: lc('export_settings'),
                        description: lc('export_settings_desc')
                    },
                    {
                        id: 'import_settings',
                        title: lc('import_settings'),
                        description: lc('import_settings_desc')
                    }
                ])
        );
    }

    function updateItem(item, key = 'key') {
        settingsPage?.updateItem?.(item, key);
    }

    let nbDevModeTap = 0;
    let devModeClearTimer;
    function onTouch(event) {
        if (event.action !== 'down') {
            return;
        }
        nbDevModeTap += 1;
        if (devModeClearTimer) {
            clearTimeout(devModeClearTimer);
        }
        if (nbDevModeTap === 6) {
            const devMode = (customLayers.devMode = !customLayers.devMode);
            nbDevModeTap = 0;
            showSnack({ message: devMode ? 'devmode on' : 'devmode off' });
            refresh?.();
            return;
        }
        devModeClearTimer = setTimeout(() => {
            devModeClearTimer = null;
            nbDevModeTap = 0;
        }, 500);
    }

    async function onLongPress(item, event) {
        try {
            switch (item.id) {
                case 'items_data_path': {
                    let result = await confirm({
                        message: lc('reset_setting', item.title),
                        okButtonText: lc('ok'),
                        cancelButtonText: lc('cancel')
                    });
                    if (!result) {
                        return;
                    }
                    const current = getItemsDataFolder();
                    const resultPath = resetItemsDataFolder();
                    if (resultPath && resultPath !== current) {
                        item.description = resultPath;
                        updateItem(item, 'id');

                        result = await confirm({
                            message: lc('move_items_data_files', current, resultPath),
                            okButtonText: lc('ok'),
                            cancelButtonText: lc('cancel')
                        });
                        if (result) {
                            Folder.fromPath(current)
                                .getEntitiesSync()
                                .forEach((entity) => {
                                    if (entity.name === 'db' || entity.name === 'item_images') {
                                        moveFileOrFolder(entity.path, path.join(resultPath, entity.name));
                                    }
                                });
                        }
                        confirmRestartApp();
                    }
                    break;
                }
                default:
                    // a slider goes back to its default, wherever its value lives
                    if (item.type === 'slider' && item.id === 'setting') {
                        if (item.store) {
                            item.store.reset?.();
                        } else if (item.default !== undefined) {
                            ApplicationSettings.remove(item.key);
                        }
                        updateItem(item);
                    }
            }
        } catch (error) {
            showError(error);
        }
    }

    async function onTap(item, event) {
        try {
            switch (item.id) {
                case 'export_settings': {
                    if (__ANDROID__ && SDK_VERSION < 29) {
                        const permRes = await request('storage');
                        if (!isPermResultAuthorized(permRes)) {
                            throw new Error(lc('missing_storage_perm_settings'));
                        }
                    }
                    const jsonStr = ApplicationSettings.getAllJSON();
                    DEV_LOG && console.log('export_settings', jsonStr);
                    if (jsonStr) {
                        await saveFile({
                            name: `${__APP_ID__}_settings_${dayjs().format('YYYY-MM-DD')}.json`,
                            data: jsonStr
                        });
                    }
                    break;
                }
                case 'import_settings': {
                    const result = await openFilePicker({
                        extensions: ['json'],

                        multipleSelection: false,
                        pickerMode: 0,
                        forceSAF: true
                    });
                    const filePath = result.files[0];
                    DEV_LOG && console.log('import_settings from file picker', filePath, File.exists(filePath));
                    if (filePath && File.exists(filePath)) {
                        showLoading();
                        const text = await File.fromPath(filePath).readText();
                        DEV_LOG && console.log('import_settings', text);
                        const json = JSON.parse(text);
                        const nativePref = ApplicationSettings.getNative();
                        if (__ANDROID__) {
                            const editor = (nativePref as android.content.SharedPreferences).edit();
                            editor.clear();
                            Object.keys(json).forEach((k) => {
                                if (k.startsWith('_')) {
                                    return;
                                }
                                const value = json[k];
                                const type = typeof value;
                                switch (type) {
                                    case 'boolean':
                                        editor.putBoolean(k, value);
                                        break;
                                    case 'number':
                                        editor.putLong(k, java.lang.Double.doubleToRawLongBits(double(value)));
                                        break;
                                    case 'string':
                                        editor.putString(k, value);
                                        break;
                                }
                            });
                            editor.apply();
                        } else {
                            const userDefaults = nativePref as NSUserDefaults;
                            const domain = NSBundle.mainBundle.bundleIdentifier;
                            userDefaults.removePersistentDomainForName(domain);
                            Object.keys(json).forEach((k) => {
                                if (k.startsWith('_')) {
                                    return;
                                }
                                const value = json[k];
                                const type = typeof value;
                                switch (type) {
                                    case 'boolean':
                                        userDefaults.setBoolForKey(value, k);
                                        break;
                                    case 'number':
                                        userDefaults.setDoubleForKey(value, k);
                                        break;
                                    case 'string':
                                        userDefaults.setObjectForKey(value, k);
                                        break;
                                }
                            });
                        }
                        await hideLoading();
                        confirmRestartApp();
                    }
                    break;
                }
                case 'clear_network_cache':
                    clearNetworkCache();
                    updateItem(item, 'id');
                    showSnack({ message: lc('network_cache_cleared') });
                    break;
                case 'share':
                    await share({
                        message: GIT_URL
                    });
                    break;
                case 'github':
                    openLink(GIT_URL);
                    break;
                case 'sponsor':
                    switch (item.type) {
                        case 'librepay':
                            openLink('https://liberapay.com/farfromrefuge');
                            break;
                        case 'patreon':
                            openLink('https://patreon.com/farfromrefuge');
                            break;

                        default:
                            if (__IOS__ && PLAY_STORE_BUILD) {
                                presentInAppSponsorBottomsheet();
                            } else {
                                // Apple requires in-app purchase for donations, so iOS opens github instead
                                openLink(__IOS__ ? GIT_URL : SPONSOR_URL);
                            }
                            break;
                    }
                    break;
                case 'review':
                    openLink(STORE_REVIEW_LINK);
                    break;
                case 'language':
                    await selectLanguage();
                    break;
                case 'map_language':
                    await selectMapLanguage();
                    break;
                case 'feedback': {
                    if (SENTRY_ENABLED) {
                        const view = createView(ScrollView);
                        const stackLayout = createView(StackLayout, {
                            padding: 10
                        });
                        const commentsTF = createView(TextView, {
                            hint: lc('comments'),
                            variant: 'outline',
                            height: 150,
                            returnKeyType: 'done'
                        });
                        const emailTF = createView(TextField, {
                            hint: lc('email'),
                            variant: 'outline',
                            autocapitalizationType: 'none',
                            autocorrect: false,
                            keyboardType: 'email',
                            returnKeyType: 'next'
                        });
                        const nameTF = createView(TextField, {
                            hint: lc('name'),
                            variant: 'outline',
                            returnKeyType: 'next'
                        });
                        stackLayout.addChild(nameTF);
                        stackLayout.addChild(emailTF);
                        stackLayout.addChild(commentsTF);
                        view.content = stackLayout;
                        const result = await confirm({
                            title: lc('send_feedback'),
                            okButtonText: l('send'),
                            cancelButtonText: l('cancel'),
                            view
                        });
                        if (result && nameTF.text?.length && commentsTF.text?.length) {
                            const eventId = Sentry.captureMessage('User Feedback');

                            Sentry.captureUserFeedback({
                                event_id: eventId,
                                name: nameTF.text,
                                email: emailTF.text,
                                comments: commentsTF.text
                            });
                            Sentry.flush();
                            showSnack({ message: l('feedback_sent') });
                        }
                    } else {
                        openLink(GIT_URL + '/issues');
                    }
                    break;
                }
                case 'gestures': {
                    await showGesturesTutorial();
                    break;
                }
                case 'navigation_pages': {
                    const DockPagesSheet = (await import('~/components/navigation/DockPagesSheet.svelte')).default;
                    await showBottomSheet({ view: DockPagesSheet });
                    updateItem(item, 'id');
                    break;
                }
                case 'third_party': {
                    const ThirdPartySoftwareBottomSheet = (await import('~/components/settings/ThirdPartySoftwareBottomSheet.svelte')).default;
                    showBottomSheet({
                        view: ThirdPartySoftwareBottomSheet
                    });
                    break;
                }
                case 'data_path': {
                    if (await pickLocalDataFolder()) {
                        updateItem(item, 'id');
                        confirmRestartApp();
                    }
                    break;
                }
                case 'items_data_path': {
                    const result = await pickFolder({
                        permissions: {
                            read: true,
                            write: true,
                            recursive: true,
                            persistable: true
                        }
                    });
                    const resultPath = result.folders[0];
                    if (resultPath) {
                        const toUsePath = getAndroidRealPath(resultPath);
                        const current = getItemsDataFolder();
                        if (toUsePath !== current) {
                            setItemsDataFolder(toUsePath);
                            item.description = toUsePath;
                            updateItem(item, 'id');

                            const confirmed = await confirm({
                                message: lc('move_items_data_files', current, toUsePath),
                                okButtonText: lc('ok'),
                                cancelButtonText: lc('cancel')
                            });
                            if (confirmed) {
                                Folder.fromPath(current)
                                    .getEntitiesSync()
                                    .forEach((entity) => {
                                        if (entity.name === 'db' || entity.name === 'item_images') {
                                            moveFileOrFolder(entity.path, path.join(toUsePath, entity.name), resultPath + '/' + entity.name);
                                        }
                                    });
                            }
                            alert({
                                title: lc('setting_update'),
                                message: lc('please_restart_app')
                            });
                        }
                    }
                    break;
                }
                case 'token': {
                    const result = await prompt({
                        title: lc('token_key', lc(item.token)),
                        okButtonText: l('save'),
                        cancelButtonText: l('cancel'),
                        autoFocus: true,
                        defaultText: item.value
                    });
                    Utils.dismissSoftInput();
                    if (result && !!result.result && result.text.length > 0) {
                        customLayers.saveToken(item.token, result.text);
                        item.value = result.text;
                        updateItem(item, 'token');
                    }
                    break;
                }
            }
        } catch (err) {
            showError(err);
        } finally {
            hideLoading();
        }
    }

    // the checkbox of a feature's row; the row itself opens the feature's page
    function onFeatureSwitch(item, value: boolean) {
        if (item.value !== value) {
            item.value = value;
            item.store.set(value);
        }
    }

    async function onCheckBox(item, event) {
        switch (item.id) {
            case SETTINGS_ENABLE_CRASH_REPORT:
                ApplicationSettings.setBoolean(item.key || item.id, event.value);
                if (event.value) {
                    startSentry();
                } else {
                    stopSentry();
                }
                return true;
            default:
                return false; // BaseSettingsPage persists it, through the item store when there is one
        }
    }

    onMapLanguageChanged(() => refresh?.());
    $: refresh?.();
    $: if ($routeFeatures && options?.[0]?.dynamic === 'route_analysis') {
        options = getSubSettings('route_analysis');
        refresh?.();
    }
</script>

<BaseSettingsPage
    bind:this={settingsPage}
    {id}
    {itemTemplateSelector}
    collectionViewProps={{ backgroundColor: $colors.colorCanvas }}
    {getDescription}
    {getTitle}
    groupRows={true}
    iconInRow={true}
    itemComponent={SettingsRow}
    pageComponent={AppPage}
    {onCheckBox}
    onItemLongPress={onLongPress}
    onItemTap={onTap}
    optionsProvider={() => withIcons(getAvailableOptions())}
    {searchEnabled}
    sectionHeaderClass="ui-section-label"
    sliderPopoverStyle={panelPopoverStyle($colors)}
    title={title || $slc('settings')}
    bind:refresh>
    <AppBar
        slot="appBar"
        scrollBehavior="lift"
        scrollTargetId="settingsCollectionView"
        searchable={searchEnabled}
        title={title || $slc('settings')}
        translucent={true}
        onSearch={(text) => settingsPage.refresh(true, text)}
        onSearchCancel={() => settingsPage.refresh(true, null)}>
        {#each actionBarButtons as button (button.id)}
            <AppBarItem icon={button.icon} label={button.label} onTap={(event) => onTap({ id: button.id }, event)} />
        {/each}
    </AppBar>

    <Template key="slider" let:item>
        <SettingsSlider {item} />
    </Template>

    <Template key="segment" let:item>
        <SettingsSegment {item} />
    </Template>

    <Template key="featureswitch" let:item>
        <SettingsRow chevron="ph-caret-right" {item} on:tap={() => showSettings({ title: item.title, id: `settings[${item.page}]`, subSettingsOptions: item.page })}>
            <stacklayout orientation="horizontal" verticalAlignment="center">
                <switch accessibilityLabel={item.title} checked={item.value} verticalAlignment="center" on:checkedChange={(event) => onFeatureSwitch(item, event.value)} />
                <absolutelayout backgroundColor={$colors.colorOutlineVariant} height={26} marginLeft={12} marginRight={4} verticalAlignment="center" width={1} />
            </stacklayout>
        </SettingsRow>
    </Template>

    <Template key="header" let:item>
        <gridlayout rows="auto,auto">
            <gridlayout columns="*,auto,auto" margin="10 16 0 16">
                <stacklayout class="ui-donate" orientation="horizontal" verticalAlignment="center" on:tap={(event) => onTap({ id: 'sponsor' }, event)}>
                    <label class="ui-donate-heart" fontFamily={$fonts.phf} text="phf-heart" verticalAlignment="center" />
                    <label class="ui-donate-text" text={item.title} textWrap={true} verticalAlignment="center" />
                </stacklayout>
                {#if __ANDROID__}
                    <image
                        accessibilityLabel="Liberapay"
                        accessibilityRole={AccessibilityRole.Button}
                        borderRadius={6}
                        col={1}
                        height={40}
                        margin="0 10 0 10"
                        rippleColor="white"
                        src="~/assets/images/librepay.png"
                        verticalAlignment="center"
                        on:tap={(event) => onTap({ id: 'sponsor', type: 'librepay' }, event)}
                    />
                    <image
                        accessibilityLabel="Patreon"
                        accessibilityRole={AccessibilityRole.Button}
                        borderRadius={6}
                        col={2}
                        height={40}
                        rippleColor="#f96754"
                        src="~/assets/images/patreon.png"
                        on:tap={(event) => onTap({ id: 'sponsor', type: 'patreon' }, event)}
                    />
                {/if}
            </gridlayout>

            <gridlayout marginTop={20} paddingLeft={16} paddingRight={16} row={1} rows="auto,auto" verticalAlignment="center">
                <image borderRadius={25} col={1} height={50} horizontalAlignment="center" src="res://icon" width={50} />
                <label fontSize={13} horizontalAlignment="center" marginTop={4} row={1} text={version} on:touch={onTouch} />
            </gridlayout>
        </gridlayout>
    </Template>
</BaseSettingsPage>
