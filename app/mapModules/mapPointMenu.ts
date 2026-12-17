// The menu of a long press on the map (docs/design/redesign-v8, board `menus`, state 5): the same grammar as the menu of an item,
// for a point of the map that is not an item yet.
import { lc } from '@nativescript-community/l';
import type { View } from '@nativescript/core';
import { convertElevation } from '~/helpers/formatter';
import { getMapContext } from '~/mapModules/MapModule';
import { itemActionGroup, sortItemActions } from '~/mapModules/itemActionOrder';
import { type ItemMenuAction, getSharePage, openItemWeather, showItemAstronomy } from '~/mapModules/itemActions';
import { featureItemActions, featureLeadingActions } from '~/mapModules/mapFeatures';
import type { MenuPage } from '~/components/ui/menuLayout';
import type { IItem } from '~/models/Item';
import { networkService } from '~/services/NetworkService';
import { packageService } from '~/services/PackageService';
import { type MapPos, formatCoordinates } from '~/utils/geo';
import { copyTextToClipboard, showActionMenu } from '~/utils/ui/index.common';

/** What the first three tiles are, whatever the table says: the question asked of a point. */
const TILES = ['directions', 'save', 'what_is_here'];

function getMapPointMenuPage(item: IItem, position: MapPos): MenuPage<ItemMenuAction> {
    const mapContext = getMapContext();
    const actions: ItemMenuAction[] = [
        { id: 'directions', icon: 'ph-signpost', name: lc('directions'), leavesSearch: true, run: () => mapContext.mapModules.directionsPanel.addStartOrStopPoint(position, item.properties) },
        { id: 'save', icon: 'ph-bookmark-simple', name: lc('save'), run: () => mapContext.saveItem(item) },
        { id: 'what_is_here', icon: 'ph-question', name: lc('what_is_here'), run: () => mapContext.selectItem({ item, isFeatureInteresting: true }) },
        { id: 'directions_from', icon: 'ph-flag', name: lc('directions_from_here'), run: () => mapContext.mapModules.directionsPanel.addStartPoint(position, item.properties) },
        ...(networkService.canCheckWeather ? [{ id: 'weather', icon: 'ph-cloud-sun', name: lc('weather_here'), run: () => openItemWeather(item) }] : []),
        { id: 'astronomy', icon: 'ph-moon', name: lc('astronomy'), run: () => showItemAstronomy(item) },
        ...featureItemActions(item).map<ItemMenuAction>((action) => ({ id: action.id, icon: action.text, name: action.tooltip, order: action.order, run: () => action.onTap() })),
        { id: 'copy_coordinates', icon: 'ph-copy', name: lc('copy_coordinates'), run: () => copyTextToClipboard(formatCoordinates(position)) },
        { id: 'share', icon: 'ph-share-network', name: lc('share_position'), page: getSharePage(item) }
    ];
    return {
        title: formatCoordinates(position),
        icon: 'ph-crosshair-simple',
        bigActions: 3,
        actions: sortItemActions(
            actions.map((action) => ({ ...action, group: itemActionGroup(action) })),
            [...TILES, ...featureLeadingActions(item)]
        )
    };
}

/** "1 042 m · near Rue Foch": read after the menu is open, the geocoder is slow. */
async function describePoint(item: IItem, position: MapPos) {
    const [elevation, address] = await Promise.all([packageService.hasElevation() ? packageService.getElevation(position) : undefined, packageService.getItemAddress(item)]);
    const near = address?.street || address?.city;
    return [elevation ? convertElevation(elevation) : null, near ? lc('near_place', near) : null].filter((part) => !!part).join(' · ');
}

/** The menu of a point of the map, under `anchor`; runs the action picked. */
export async function showMapPointMenu(position: MapPos, anchor: View) {
    const item: IItem = { geometry: { type: 'Point', coordinates: [position.lon, position.lat] }, properties: {} };
    let shown = true;
    try {
        const action = await showActionMenu(getMapPointMenuPage(item, position), {
            anchor,
            onShown: async (update) => {
                try {
                    const subtitle = await describePoint(item, position);
                    if (shown && subtitle) {
                        update({ subtitle });
                    }
                } catch (error) {
                    DEV_LOG && console.error('describePoint', error);
                }
            }
        });
        shown = false;
        await action?.run?.();
    } finally {
        shown = false;
    }
}
