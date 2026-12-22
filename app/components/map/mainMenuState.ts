import type { MapMenuItem } from '~/mapModules/mapFeatures';

export interface MainMenuRow {
    id: string;
    title: string;
    icon?: string;
    /** a switch at the end of the row */
    checked?: boolean;
}

// the legend is a quick switch and the gestures a footer button: neither is a row
const NOT_ROWS = new Set(['legend', 'gestures']);

export function featureRows(items: MapMenuItem[], section: MapMenuItem['section']): MainMenuRow[] {
    return items.filter((item) => (item.section ?? 'app') === section && !NOT_ROWS.has(item.id)).map(({ checked, icon, id, title }) => ({ checked, icon, id, title }));
}
