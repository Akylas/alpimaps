// The menu of a long press on the map (docs/design/redesign-v8, board `menus`, state 5): the same grammar as the menu of an item,
// for a point of the map that is not an item yet.
import { lc } from '~/helpers/locale';
import type { View } from '@nativescript/core';
import { convertElevation } from '~/helpers/formatter';
import { getMapContext } from '~/mapModules/MapModule';
import { itemActionGroup, sortItemActions } from '~/mapModules/itemActionOrder';
import { type ItemMenuAction, astronomyAction, directionsAction, featureMenuActions, saveAction, shareAction, weatherActions } from '~/mapModules/itemActions';
import { featureLeadingActions } from '~/mapModules/mapFeatures';
import type { MenuPage } from '~/components/ui/menuLayout';
import type { IItem } from '~/models/Item';
import { packageService } from '~/services/PackageService';
import { type MapPos, formatCoordinates } from '~/utils/geo';
import { copyTextToClipboard, showActionMenu } from '~/utils/ui/index.common';

/** What the first three tiles are, whatever the table says: the question asked of a point. */
const TILES = ['directions', 'save', 'what_is_here'];

function getMapPointMenuPage(item: IItem, position: MapPos): MenuPage<ItemMenuAction> {
    const mapContext = getMapContext();
    const actions: ItemMenuAction[] = [
        directionsAction(item, position),
        saveAction(item),
        { id: 'what_is_here', icon: 'ph-question', name: lc('what_is_here'), run: () => mapContext.selectItem({ item, isFeatureInteresting: true }) },
        ...weatherActions(item, lc('weather_here')),
        astronomyAction(item),
        ...featureMenuActions(item),
        { id: 'copy_coordinates', icon: 'ph-copy', name: lc('copy_coordinates'), run: () => copyTextToClipboard(formatCoordinates(position)) },
        shareAction(item, lc('share_position'))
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

/** The menu of a point of the map, at `point` (dips from the top left of `anchor`); runs the action picked. */
export async function showMapPointMenu(position: MapPos, anchor: View, point: { x: number; y: number }) {
    const item: IItem = { geometry: { type: 'Point', coordinates: [position.lon, position.lat] }, properties: {} };
    let shown = true;
    try {
        const action = await showActionMenu(getMapPointMenuPage(item, position), {
            anchor,
            point,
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
