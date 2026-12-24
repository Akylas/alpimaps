import addressFormatter from '@akylas/address-formatter';
import { VerticalPosition } from '@nativescript-community/ui-popover';
import { Application, type View } from '@nativescript/core';
import dayjs from 'dayjs';
import { get } from 'svelte/store';
import { osmicon } from '~/helpers/formatter';
import { langStore, lc } from '~/helpers/locale';
import { openUrl } from '@nativescript/core/utils';
import { share } from '@akylas/nativescript-app-utils/share';
import { showError } from '@shared/utils/showError';
import { navigate } from '@shared/utils/svelte/ui';
import { formatter } from '~/mapModules/ItemFormatter';
import { getMapContext, handleMapAction } from '~/mapModules/MapModule';
import type { MenuAction, MenuPage } from '~/components/ui/menuLayout';
import { loopPanelOpen } from '~/features/loops/loopStore';
import { itemActionGroup, sortItemActions } from '~/mapModules/itemActionOrder';
import { featureItemActions, featureLeadingActions } from '~/mapModules/mapFeatures';
import type { IItem, Item } from '~/models/Item';
import { networkService } from '~/services/NetworkService';
import type { MapPos } from '~/utils/geo';
import { hideLoading, openURL, showActionMenu, showLoading } from '~/utils/ui/index.common';
import { fonts } from '~/variables';

const Intent = __ANDROID__ ? android.content.Intent : undefined;

/** One entry of an item's action menu: everything it needs is the item it was built for. */
export interface ItemMenuAction extends MenuAction {
    /** where a feature's action sits among the built-in ones, see `itemActionOrder.ts` */
    order?: number;
    /** the action needs the map: search should let go of the screen */
    leavesSearch?: boolean;
    /** missing on an action that opens a sub menu */
    run?: () => void | Promise<void>;
}

export function openItemWikipedia(item: Item) {
    try {
        const props = item?.properties;
        if (props?.wikipedia) {
            openURL(`https://wikipedia.org/wiki/${props.wikipedia}`);
        } else if (props?.name) {
            openURL(`https://wikipedia.org/wiki/Special:Search?search=${props.name}`);
        }
    } catch (error) {
        showError(error);
    }
}

export function openItemInOpenStreetMap(item: Item) {
    try {
        if (item && !item.route && item.geometry.type === 'Point') {
            const [lon, lat] = item.geometry.coordinates;
            openURL(`https://www.openstreetmap.org/#map=${Math.round(getMapContext().getMap().camera().zoom())}/${lat}/${lon}`);
        }
    } catch (error) {
        showError(error);
    }
}

export function searchItemOnWeb(item: Item, canUseWebsite = true) {
    let query: string;
    try {
        const props = item?.properties;
        if (props) {
            query = formatter.getItemName(item) || formatter.getItemPositionToString(item);
            if (canUseWebsite && props.website) {
                query = props.website;
            } else if (props.address?.county && props.address?.county !== query) {
                query += ' ' + props.address.county;
            }
            DEV_LOG && console.log('searchWeb', query);
            if (query) {
                if (__ANDROID__) {
                    const intent = new Intent(Intent.ACTION_WEB_SEARCH);
                    intent.putExtra('query', query);
                    Application.android.startActivity.startActivity(intent);
                } else {
                    throw new Error();
                }
            }
        }
    } catch (err) {
        if (query) {
            openURL(`https://duckduckgo.com/?ks=s&ko=-2&kaj=m&k1=-1&q=${encodeURIComponent(query).toLowerCase().replace('/s+/g', '+')}`);
        }
    }
}

export async function showItemInformation(item: Item) {
    try {
        const ItemInfo = (await import('~/components/items/ItemInfo.svelte')).default;
        navigate({ page: ItemInfo, props: { item } });
    } catch (error) {
        showError(error);
    }
}

export function showItemAstronomy(item: IItem) {
    if (item) {
        const positions = item.geometry.type === 'Point' ? item.geometry?.['coordinates'] : item.geometry?.['coordinates'][0];
        const name = formatter.getItemTitle(item);
        const subtitle = formatter.getItemSubtitle(item, name);
        handleMapAction('astronomy', { name, subtitle, location: { lat: positions[1], lon: positions[0] }, timezone: item.properties.timezone });
    }
}

function weatherUrl(scheme: string, item: IItem) {
    if (item.geometry.type !== 'Point') {
        return null;
    }
    const [lon, lat] = item.geometry.coordinates;
    let url = `${scheme}://query?lat=${lat}&lon=${lon}&name=${formatter.getItemTitle(item)}`;
    if (item.properties.address) {
        url += `&address=${JSON.stringify(item.properties.address)}`;
    }
    return url;
}

export function openItemWeather(item: IItem) {
    try {
        let url: string;
        if (__ANDROID__) {
            url = weatherUrl('weather', item);
        } else if (item.geometry.type === 'Point') {
            url = `https://weather.apple.com/?lat=${item.geometry.coordinates[1]}&lng=${item.geometry.coordinates[0]}`;
        }
        DEV_LOG && console.log('checkWeather', url);
        if (url) {
            openUrl(url);
        }
    } catch (err) {
        showError(err);
    }
}

/** Android only: the alternate weather app. */
export function openItemWeatherAlternate(item: Item) {
    if (__ANDROID__) {
        try {
            const url = weatherUrl('ossweather', item);
            if (url) {
                openUrl(url);
            }
        } catch (err) {
            showError(err);
        }
    }
}

/** What a share action does while the app is busy: the loading mask, and the error, if any. */
async function runShare(task: () => Promise<unknown>) {
    try {
        showLoading();
        await task();
    } catch (error) {
        showError(error);
    } finally {
        hideLoading();
    }
}

/** The ways to share an item: its address or position, its file as GeoJSON or GPX, saved or sent. */
function getShareActions(item: IItem): ItemMenuAction[] {
    const filename = () => dayjs().format('YYYY-MM-DDTHH-mm-ss');
    const itemsModule = () => getMapContext().mapModule('items');
    const actions: ItemMenuAction[] = [];
    if (item.properties?.address) {
        actions.push({
            id: 'address',
            icon: 'ph-map-pin',
            name: lc('address'),
            group: 0,
            run: () => {
                const address = { ...item.properties.address };
                if (!address.name) {
                    address.name = item.properties.name;
                }
                share({ message: addressFormatter.format(address, { fallbackCountryCode: get(langStore) }) }, { dialogTitle: lc('share') });
            }
        });
    }
    if (!item.route) {
        actions.push({
            id: 'position',
            icon: 'ph-crosshair',
            name: lc('position'),
            group: 0,
            run: async () => {
                await shareItemPosition(item);
            }
        });
    }
    actions.push(
        { id: 'share_geojson', icon: 'ph-share-network', name: lc('share_geoson'), group: 1, run: () => runShare(() => itemsModule().shareItemsAsGeoJSON([item], filename())) },
        { id: 'export_geojson', icon: 'ph-download-simple', name: lc('export_geoson'), group: 1, run: () => runShare(() => itemsModule().exportItemsAsGeoJSON([item], filename())) }
    );
    if (item.route) {
        if (item.analysis) {
            actions.push({
                id: 'share_geojson_data',
                icon: 'ph-share-network',
                name: lc('share_geoson_data'),
                group: 1,
                run: () => runShare(() => itemsModule().shareItemsAsGeoJSON([item], filename(), true))
            });
        }
        actions.push(
            { id: 'share_gpx', icon: 'ph-share-network', name: lc('share_gpx'), group: 1, run: () => runShare(() => itemsModule().shareItemsAsGPX([item], filename())) },
            { id: 'export_gpx', icon: 'ph-download-simple', name: lc('export_gpx'), group: 1, run: () => runShare(() => itemsModule().exportItemsAsGPX([item], filename())) }
        );
    }
    return actions;
}

/** The share menu of an item: the page the action `share` opens in place, and the menu of the share buttons. */
export function getSharePage(item: IItem): MenuPage<ItemMenuAction> {
    return { title: lc('share'), subtitle: formatter.getItemTitle(item), icon: 'ph-share-network', actions: getShareActions(item) };
}

/** The share menu of an item at `anchor`. */
export async function shareItem(item: Item, anchor: View, vertPos = VerticalPosition.ABOVE) {
    try {
        const action = await showActionMenu(getSharePage(item), { anchor, vertPos });
        await action?.run?.();
    } catch (error) {
        showError(error);
    }
}

export function shareItemPosition(item: IItem) {
    return share({ message: formatter.getItemPositionToString(item) }, { dialogTitle: lc('share') });
}

// The actions the menu of an item and the menu of a map point have in common: one definition each, the menus choose and order them.

export function directionsAction(item: IItem, position: MapPos): ItemMenuAction {
    const mapContext = getMapContext();
    return {
        id: 'directions',
        icon: 'ph-arrow-bend-up-right',
        name: lc('directions'),
        prominent: true,
        leavesSearch: true,
        run: () => mapContext.mapModules.directionsPanel.addStartOrStopPoint(position, item.properties)
    };
}

export function saveAction(item: IItem): ItemMenuAction {
    const mapContext = getMapContext();
    return { id: 'save', icon: 'ph-bookmark-simple', name: lc('save'), leavesSearch: true, run: () => mapContext.saveItem(item) };
}

/** Nothing when the weather cannot be checked. */
export function weatherActions(item: IItem, name = lc('weather')): ItemMenuAction[] {
    return networkService.canCheckWeather ? [{ id: 'weather', icon: 'ph-cloud-sun', name, run: () => openItemWeather(item) }] : [];
}

export function astronomyAction(item: IItem): ItemMenuAction {
    return { id: 'astronomy', icon: 'ph-moon', name: lc('astronomy'), run: () => showItemAstronomy(item) };
}

export function featureMenuActions(item: IItem): ItemMenuAction[] {
    return featureItemActions(item).map((featureAction) => ({
        id: featureAction.id,
        icon: featureAction.text,
        name: featureAction.tooltip,
        order: featureAction.order,
        leavesSearch: featureAction.leavesSearch ?? true,
        run: () => featureAction.onTap()
    }));
}

export function shareAction(item: IItem, name = lc('share')): ItemMenuAction {
    return { id: 'share', icon: 'ph-share-network', name, page: getSharePage(item) };
}

/** The actions of the menu behind a search result: the ones of the selected-item sheet that only need the item itself, in their groups. */
export function getItemMenuActions(item: Item): ItemMenuAction[] {
    if (!item) {
        return [];
    }
    const actions: ItemMenuAction[] = [{ id: 'information', icon: 'ph-info', name: lc('information'), run: () => showItemInformation(item) }];
    // the loops and the route planner do not run together
    if (item.geometry?.type === 'Point' && !get(loopPanelOpen)) {
        const [lon, lat] = item.geometry.coordinates;
        actions.push(directionsAction(item, { lat, lon }));
    }
    if (!item.id && !item.route?.osmid) {
        actions.push(saveAction(item));
    }
    const leading = featureLeadingActions(item);
    if (!item.route) {
        if (item.properties?.name) {
            actions.push({ id: 'wikipedia', icon: 'ph-book-open', name: lc('wikipedia'), run: () => openItemWikipedia(item) });
        }
        actions.push({ id: 'web', icon: 'ph-globe-hemisphere-west', name: lc('search_web'), run: () => searchItemOnWeb(item) });
        actions.push(...weatherActions(item), astronomyAction(item), ...featureMenuActions(item), shareAction(item));
    }
    return sortItemActions(
        actions.map((action) => ({ ...action, group: itemActionGroup(action) })),
        leading
    );
}

/** What the header of the menu of an item says: the glyph of its kind, its name, and what it is. */
export function getItemMenuHeader(item: Item): Pick<MenuPage, 'title' | 'subtitle' | 'icon' | 'iconFontFamily'> {
    const title = formatter.getItemTitle(item);
    const route = item.properties?.route;
    const isProfileRoute = !!item.route && (route?.type === 'pedestrian' || route?.type === 'bicycle');
    const { icon, fontFamily } = isProfileRoute
        ? { icon: formatter.getRouteIcon(route.type, route.subtype), fontFamily: get(fonts).app }
        : { icon: osmicon(formatter.geItemIcon(item)), fontFamily: 'osm' };
    return {
        title,
        subtitle: [formatter.getItemCategory(item), formatter.getItemSubtitle(item, title)].filter((part) => !!part).join(' · '),
        icon,
        iconFontFamily: fontFamily
    };
}

/** The menu of an item: its first three actions as big tiles, the others in the list. `extraActions` close the list. */
export function getItemMenuPage(item: Item, extraActions: ItemMenuAction[] = []): MenuPage<ItemMenuAction> {
    return {
        ...getItemMenuHeader(item),
        bigActions: 3,
        actions: [...getItemMenuActions(item), ...extraActions.map((action) => ({ ...action, group: 3 }))]
    };
}
