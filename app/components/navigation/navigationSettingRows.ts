import type { PeakFinderSettingRow as SettingRow } from '~/components/peaks/peakFinderSettingRows';
import { lc } from '~/helpers/locale';
import { NAVIGATION_SECTION_TITLES, NavigationSection, navigationPagesSummary, visibleParams } from '~/stores/navigationStore';

export type NavigationSettingRow = Omit<SettingRow, 'type'> & { type: SettingRow['type'] | 'pages' | 'reset' };

export interface NavigationSettingsTab {
    id: NavigationSection;
    icon: string;
    /** the filled glyph of the chosen tab */
    activeIcon: string;
}

export const NAVIGATION_TABS: NavigationSettingsTab[] = [
    { id: NavigationSection.Camera, icon: 'ph-video-camera', activeIcon: 'phf-video-camera' },
    { id: NavigationSection.Display, icon: 'ph-device-mobile', activeIcon: 'phf-device-mobile' },
    { id: NavigationSection.Gps, icon: 'ph-crosshair', activeIcon: 'phf-crosshair' },
    { id: NavigationSection.OffRoute, icon: 'ph-arrows-split', activeIcon: 'phf-arrows-split' },
    { id: NavigationSection.Recording, icon: 'ph-record', activeIcon: 'phf-record' }
];

export function navigationTabTitle(section: NavigationSection) {
    return NAVIGATION_SECTION_TITLES[section]();
}

/** The rows of one tab of the `NavigationSettings` sheet: the parameters of its section, in their own order. */
export function navigationTabRows(section: NavigationSection): NavigationSettingRow[] {
    const params = visibleParams().filter((param) => param.section === section);
    // opens the list of the dock's pages: which are on, in what order
    const pages: NavigationSettingRow[] = section === NavigationSection.Display ? [{ type: 'pages', title: lc('navigation_pages'), description: navigationPagesSummary() }] : [];
    const reset: NavigationSettingRow = { type: 'reset', title: lc('reset_settings') };
    return [
        ...pages,
        ...params.map((param): NavigationSettingRow => {
            const row = { title: param.title(), description: param.description?.(), store: param.store };
            switch (param.type) {
                case 'boolean':
                    return { ...row, type: 'switch' };
                case 'choice':
                    return { ...row, type: 'segment', options: param.choices() };
                default:
                    return { ...row, type: 'slider', min: param.min, max: param.max, step: param.step, format: param.formatter };
            }
        }),
        reset
    ];
}
