// Where each map option sits in the options sheet, and the list of rows a tab comes to. No store or UI
// import: what an option is (a switch, a slider...) and whether it is available comes from `resolve`.

import { type RowPosition, rowPosition } from '~/components/ui/classes';

export type MapOptionTabId = 'layers' | 'labels' | 'features' | '3d' | 'display';

export interface MapOptionTab {
    id: MapOptionTabId;
    title: string;
    icon: string;
    /** the glyph of the chosen tab: filled */
    activeIcon: string;
}

export const MAP_OPTION_TABS: MapOptionTab[] = [
    { id: 'layers', title: 'map_options_layers', icon: 'ph-stack', activeIcon: 'phf-stack' },
    { id: 'labels', title: 'map_options_labels', icon: 'ph-text-t', activeIcon: 'phf-text-t' },
    { id: 'features', title: 'map_options_features', icon: 'ph-line-segments', activeIcon: 'phf-line-segments' },
    { id: '3d', title: 'map_options_3d', icon: 'ph-cube', activeIcon: 'phf-cube' },
    { id: 'display', title: 'map_options_display', icon: 'ph-device-mobile', activeIcon: 'phf-device-mobile' }
];

export interface MapOptionPlacement {
    key: string;
    tab: MapOptionTabId;
    group: string;
    /** Listed under the group's tiles, only while this option is on. */
    parent?: string;
}

/** The group holding the zoom thresholds: one accordion at the end of the display tab. */
export const ZOOM_GROUP = 'advanced';

const zoomKeys = [
    'building_min_zoom',
    'routes_dash_min_zoom',
    'city_min_zoom',
    'river_label_min_zoom',
    'path_min_zoom',
    'track_min_zoom',
    'tunnel_min_zoom',
    'water_min_zoom',
    'campsite_min_zoom',
    'scrub_pattern_zoom',
    'scree_pattern_zoom',
    'rock_pattern_zoom',
    'forest_pattern_zoom',
    'wetland_pattern_zoom',
    'hillshade_max_zoom'
];

const place = (tab: MapOptionTabId, group: string, keys: string[]): MapOptionPlacement[] => keys.map((key) => ({ key, tab, group }));

/** In display order. */
export const MAP_OPTION_PLACEMENT: MapOptionPlacement[] = [
    ...place('layers', 'map_options_overlays', ['contours', 'slopes', 'show_routes', 'items', 'buildings']),
    { key: 'contoursOpacity', tab: 'layers', group: 'map_options_overlays', parent: 'contours' },
    { key: 'routes_type', tab: 'layers', group: 'map_options_overlays', parent: 'show_routes' },
    ...place('layers', 'map_options_gestures', ['rotation', 'pitch', 'preload']),
    ...place('layers', 'map_options_travel', ['travel_mode_choice']),
    ...place('labels', 'map_options_poi', ['poi_label_color', 'poiStyle', 'poi_on_roof', 'sac_scale_labels']),
    ...place('labels', 'map_options_shields', ['road_shields', 'route_shields', 'items_show_km_shields', 'road_shield_min_dist', 'road_shield_spacing', 'oneway_emphasis']),
    ...place('features', 'map_options_boundaries', ['show_boundaries', 'sub_boundaries', 'polygons_border']),
    ...place('features', 'map_options_transport', ['show_tram', 'show_underground', 'emphasis_rails', 'road_osm_low']),
    ...place('features', 'map_options_outdoor', ['highlight_drinking_water', 'campsite_allow_overlap', 'show_caravan_site', 'mtb_markings', 'show_pistes']),
    ...place('3d', 'map_options_relief', ['lighting', 'models_3d', 'building_ao', 'building_opacity', 'label_occlusion']),
    ...place('display', 'map_options_eink', ['eink_color']),
    ...place('display', 'map_options_color', ['dark_map', 'color_boost_saturation', 'color_boost_contrast']),
    ...place('display', 'map_options_text', ['_fontscale']),
    ...place('display', ZOOM_GROUP, zoomKeys)
];

export interface MapOptionBase {
    kind: 'switch' | 'slider' | 'zoom' | 'segment';
    description?: string;
    /** Left to the style until the user sets it: needs a row to show where it stands. */
    styleOwned?: boolean;
}

/**
 * A tile is a plain show/hide that means what its title says on any tile source and costs nothing.
 * Anything else gets a row: a value, a style default, or a switch that depends on the tiles, costs
 * performance or is not obvious from its title. That one has a description, which is what makes it a row.
 */
export function isTile(option: MapOptionBase) {
    return option.kind === 'switch' && !option.description && !option.styleOwned;
}

export type Resolve<T extends MapOptionBase> = (key: string) => T | null;

/** The tabs with at least one option the style offers. */
export function visibleTabs<T extends MapOptionBase>(resolve: Resolve<T>): MapOptionTab[] {
    return MAP_OPTION_TABS.filter((tab) => MAP_OPTION_PLACEMENT.some((placement) => placement.tab === tab.id && !placement.parent && resolve(placement.key)));
}

export type MapOptionItem<T extends MapOptionBase> =
    | { type: 'sectionheader'; title: string }
    | { type: 'tiles'; options: T[] }
    | { type: 'row'; option: T; icon?: string; expanded?: boolean; position?: RowPosition }
    | { type: 'accordion'; title: string; options: T[]; open: boolean; position?: RowPosition };

/**
 * The list of a tab: per group a header, its tiles as one item (the quick switches wrap them), then its other options.
 * `isOn` tells whether a parent option is on, to list its children.
 */
export function tabItems<T extends MapOptionBase & { key: string; icon?: string }>(tab: MapOptionTabId, resolve: Resolve<T>, isOn: (key: string) => boolean, zoomOpen: boolean): MapOptionItem<T>[] {
    const groups = new Map<string, { tiles: T[]; rows: T[] }>();
    for (const placement of MAP_OPTION_PLACEMENT) {
        const option = placement.tab === tab && resolve(placement.key);
        if (!option || (placement.parent && !isOn(placement.parent))) {
            continue;
        }
        let group = groups.get(placement.group);
        if (!group) {
            group = { tiles: [], rows: [] };
            groups.set(placement.group, group);
        }
        (isTile(option) ? group.tiles : group.rows).push(option);
    }
    const items: MapOptionItem<T>[] = [];
    for (const [title, { rows, tiles }] of groups) {
        items.push({ type: 'sectionheader', title });
        if (title === ZOOM_GROUP) {
            // the accordion and its thresholds are one card
            const count = zoomOpen ? rows.length + 1 : 1;
            items.push({ type: 'accordion', title: 'map_options_zoom', options: rows, open: zoomOpen, position: rowPosition(0, count) });
            if (zoomOpen) {
                rows.forEach((option, index) => items.push({ type: 'row', option, icon: option.icon, position: rowPosition(index + 1, count) }));
            }
            continue;
        }
        if (tiles.length) {
            items.push({ type: 'tiles', options: tiles });
        }
        rows.forEach((option, index) => items.push({ type: 'row', option, icon: option.icon, position: rowPosition(index, rows.length) }));
    }
    return items;
}

/** Whether a list row would be drawn as the other: a row is recycled for the same item, not for an equal option object. */
function sameItem<T extends MapOptionBase & { key: string }>(first: MapOptionItem<T>, second: MapOptionItem<T>) {
    switch (first.type) {
        case 'sectionheader':
            return second.type === 'sectionheader' && first.title === second.title;
        case 'tiles':
            return second.type === 'tiles' && first.options.map((option) => option.key).join() === second.options.map((option) => option.key).join();
        case 'row':
            return second.type === 'row' && first.option.key === second.option.key && !!first.expanded === !!second.expanded && first.position === second.position;
        case 'accordion':
            return second.type === 'accordion' && first.title === second.title && first.open === second.open && first.position === second.position;
    }
}

/** The splice turning `previous` into `next`: the rows both lists share at the start and the end stay as they are. */
export function itemsChange<T extends MapOptionBase & { key: string }>(previous: MapOptionItem<T>[], next: MapOptionItem<T>[]) {
    const shortest = Math.min(previous.length, next.length);
    let start = 0;
    while (start < shortest && sameItem(previous[start], next[start])) {
        start++;
    }
    let end = 0;
    while (end < shortest - start && sameItem(previous[previous.length - 1 - end], next[next.length - 1 - end])) {
        end++;
    }
    return { start, deleteCount: previous.length - start - end, insert: next.slice(start, next.length - end) };
}
