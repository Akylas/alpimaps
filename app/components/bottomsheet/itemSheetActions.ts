import { lc } from '~/helpers/locale';
import type { MapItemAction } from '~/mapModules/mapFeatures';
import type { Item } from '~/models/Item';

/** What the sheet's buttons and menu run: the built-in ones through the sheet's handlers, a feature's own through its `onTap`. */
export interface SheetAction extends Partial<MapItemAction> {
    id: string;
    text: string;
    when: boolean;
    label?: string;
}

/** What the sheet knows of the item it shows, which decides its actions. `editingId` is the id of the item being edited, if any. */
export function itemSheetState(item: Item, editingId: number | undefined) {
    const isRoute = !!item?.route;
    // a waymarked route of the routes tiles: there is nothing to plan until it is saved
    const isTileRoute = isRoute && !item.id && (!!item.route.osmid || item.properties?.layer === 'route' || item.properties?.layer === 'routes');
    const isEditingItem = !!item?.properties.editingId && item?.properties.editingId === editingId;
    return {
        isRoute,
        isTileRoute,
        isEditingItem,
        canBeEdited: !!item && !!item.id && !isEditingItem,
        canBeAdded: !!item && ((!item.id && !item.route?.osmid) || !!isEditingItem),
        canQueryProfile: isRoute && !!item?.id,
        canQueryStats: isRoute && !!item?.id
    };
}

/** Every built-in action of the sheet, with whether the item has it now. */
export function builtInSheetActions({
    canBeAdded,
    canBeEdited,
    canBeNavigated,
    canCheckWeather,
    canQueryProfile,
    canQueryStats,
    hasLocation,
    isEditingItem,
    isRoute,
    isTileRoute,
    item,
    needsInstructions
}: {
    canBeAdded: boolean;
    canBeEdited: boolean;
    canBeNavigated: boolean;
    canCheckWeather: boolean;
    canQueryProfile: boolean;
    canQueryStats: boolean;
    hasLocation: boolean;
    isEditingItem: boolean;
    isRoute: boolean;
    isTileRoute: boolean;
    item: Item;
    needsInstructions: boolean;
}): SheetAction[] {
    return [
        { id: 'information', when: !!item && !isRoute, text: 'mdi-information-outline', tooltip: lc('information') },
        { id: 'plan', when: isRoute && !isTileRoute, text: 'mdi-calendar-clock', tooltip: lc('plan') },
        {
            id: 'save',
            when: canBeAdded,
            text: isEditingItem ? 'mdi-content-save-outline' : 'mdi-map-plus',
            label: isEditingItem ? lc('save') : lc('add'),
            tooltip: isEditingItem ? lc('save') : lc('add')
        },
        { id: 'navigate', when: canBeNavigated, text: 'mdi-navigation', tooltip: lc('start_navigation') },
        { id: 'instructions', when: needsInstructions, text: 'mdi-sign-direction', tooltip: lc('get_directions_for_track') },
        { id: 'profile', when: isRoute && canQueryProfile, text: 'mdi-chart-areaspline', tooltip: lc('elevation_profile') },
        { id: 'stats', when: isRoute && canQueryStats, text: 'mdi-chart-bar-stacked', tooltip: lc('road_stats') },
        { id: 'hide', when: !!item?.id && isRoute, text: 'mdi-eye-off', tooltip: lc('hide') },
        { id: 'edit', when: canBeEdited, text: 'mdi-pencil', tooltip: lc('edit') },
        { id: 'web', when: !!item && (!isRoute || (!!item.properties?.name && item.properties.hasRealName !== false)), text: 'ph-globe-hemisphere-west', tooltip: lc('search_web') },
        { id: 'wikipedia', when: !isRoute && !!item?.properties?.name, text: 'ph-book-open-text', tooltip: lc('wikipedia') },
        { id: 'weather', when: canCheckWeather && !isRoute, text: 'mdi-weather-partly-cloudy', tooltip: lc('weather') },
        { id: 'astronomy', when: !isRoute, text: 'mdi-weather-night', tooltip: lc('astronomy') },
        { id: 'compass', when: !isRoute || !item?.id || hasLocation, text: 'ph-compass', tooltip: lc('compass') },
        { id: 'address', when: !!item && !isRoute && !item.properties?.address, text: 'mdi-home-search-outline', label: lc('address'), tooltip: lc('get_address') },
        { id: 'share', when: true, text: 'mdi-share-variant', tooltip: lc('share') }
    ];
}

/** What the filled button does for this item: save while editing, start a route, add a point to the route being planned, add a new place, else edit. */
export function getMainActionId(isEditing: boolean, canNavigate: boolean, canAdd: boolean, canEdit: boolean, actions: { id: string; main?: boolean }[]) {
    switch (true) {
        case isEditing:
            return 'save';
        // a waypoint of the route being planned: its own sheet action, not the save or navigate of a place
        case actions.some((action) => action.id === 'remove_waypoint'):
            return 'remove_waypoint';
        case canNavigate:
            return 'navigate';
        case actions.some((action) => action.id === 'add_waypoint'):
            return 'add_waypoint';
        case canAdd:
            return 'save';
        case canEdit:
            return 'edit';
        default:
            return actions.find((action) => action.main)?.id ?? null;
    }
}
