import * as api from '@nativescript-community/ui-massifmaps/api';
import { File, Folder, knownFolders, path } from '@nativescript/core/file-system';
import { lc } from '~/helpers/locale';
import { MASSIF_PACKAGE, MASSIF_VARIANTS } from '~/utils/massif';
import { getDataFolder, getSavedMBTilesDir } from '~/utils/utils';

export interface StyleVariant {
    id: string;
    name: string;
    /** `<package>~<project>`, what setMapStyle takes */
    style: string;
    /** set for a Massif project: the `variant` style parameter, switched without a reload */
    variant?: string;
    icon: string;
    swatch: [string, string];
    iconColor: string;
    /** a rendered square of the style, shown instead of the swatch */
    preview?: string;
    selected?: boolean;
}
export interface StyleFamily {
    id: string;
    name: string;
    subtitle: string;
    variants: StyleVariant[];
}

const VARIANT_LOOKS: { [k: string]: { icon: string; iconColor: string; swatch: [string, string] } } = {
    streets: { icon: 'mdi-city-variant-outline', iconColor: '#5d6b7a', swatch: ['#f7f4ee', '#c9d7e6'] },
    outdoor: { icon: 'mdi-pine-tree', iconColor: '#3f6b2a', swatch: ['#eef3e3', '#a9cf8a'] },
    topo: { icon: 'mdi-terrain', iconColor: '#7a5a32', swatch: ['#f6eedc', '#c9ad7e'] },
    hybrid: { icon: 'mdi-satellite-variant', iconColor: '#e8efe2', swatch: ['#3d5236', '#1f2a1c'] },
    eink: { icon: 'mdi-book-open-variant', iconColor: '#000000', swatch: ['#ffffff', '#9a9a9a'] }
};
const LEGACY_LOOK = { icon: 'mdi-map-outline', iconColor: '#5d6b7a', swatch: ['#f2efe9', '#d6d2c8'] as [string, string] };

function stylePreview(name: string) {
    const file = path.join(knownFolders.currentApp().path, 'assets', 'images', 'styles', `massif-${name}.png`);
    return File.exists(file) ? file : undefined;
}
export async function listStyleFamilies(): Promise<StyleFamily[]> {
    function filterEntity(e) {
        return !/(inner|admin|cleaned|base)/.test(e.name);
    }
    async function getFolderEntities(folderPath): Promise<(File | Folder)[]> {
        if (Folder.exists(folderPath)) {
            return (await Folder.fromPath(folderPath).getEntities()).filter(filterEntity);
        }
        return [];
    }
    const stylePath = path.join(knownFolders.currentApp().path, 'assets', 'styles');
    const entities = (
        await Promise.all(
            [stylePath, path.join(getDataFolder(), 'styles'), path.join(getSavedMBTilesDir(), 'styles'), ...(PRODUCTION ? [] : ['/storage/emulated/0/Documents/dev/alpimaps/dev_assets/styles'])].map(getFolderEntities)
        )
    ).flat();
    const families: StyleFamily[] = [];
    for (let index = 0; index < entities.length; index++) {
        const e = entities[index];
        const packageName = e.path.startsWith(stylePath) ? e.name.replace(/\.zip$/, '') : e.path;
        let styleNames: string[];
        if (Folder.exists(e.path)) {
            styleNames = (await Folder.fromPath(e.path).getEntities()).filter((s) => s.name.endsWith('.json') || s.name.endsWith('.xml')).map((s) => s.name.split('.')[0]);
        } else {
            try {
                // the archive, only to list what is in it: `assetNames` is a plain property
                const pack = api.create('assets', `assets.probe.${e.name}`, { type: 'zip', data: { type: 'url', url: `file://${e.path}` } });
                styleNames = pack
                    .get('assetNames')
                    .filter((s) => s.endsWith('.xml'))
                    .map((s) => s.split('.')[0]);
                pack.destroy();
            } catch (error) {
                console.error(error, error.stack);
                continue;
            }
        }
        const data = (name: string) => (e.path.startsWith(stylePath) ? e.name : e.path) + '~' + name;
        if (packageName === MASSIF_PACKAGE) {
            // the folder (dev) and the zip (release) are the same styles: list them once
            if (families.some((f) => f.id === 'massif')) {
                continue;
            }
            // one row: the five variants of one project (a style parameter, no reload), then the
            // Alpimaps OSM look, a project of its own (its colour sheets differ)
            const variants: StyleVariant[] = MASSIF_VARIANTS.map((variant) => {
                const look = VARIANT_LOOKS[variant];
                return {
                    id: variant,
                    name: lc('variant_' + variant),
                    style: `${MASSIF_PACKAGE}~${MASSIF_PACKAGE}`,
                    variant,
                    icon: look.icon,
                    iconColor: look.iconColor,
                    swatch: look.swatch,
                    preview: stylePreview(variant)
                };
            });
            if (styleNames.includes('alpimaps')) {
                variants.push({
                    id: 'alpimaps',
                    name: 'OSM',
                    style: `${MASSIF_PACKAGE}~alpimaps`,
                    icon: 'mdi-map-legend',
                    iconColor: '#7a5a32',
                    swatch: ['#f2efe9', '#aad3df'],
                    preview: stylePreview('osm')
                });
            }
            families.unshift({ id: 'massif', name: 'Massif', subtitle: '', variants });
            continue;
        }
        const variants = styleNames
            .filter((name) => name !== 'project' && name !== 'legend')
            .map((name) => {
                const look = VARIANT_LOOKS[name] || LEGACY_LOOK;
                return { id: name, name, style: data(name), icon: look.icon, iconColor: look.iconColor, swatch: look.swatch };
            });
        if (variants.length) {
            families.push({ id: data(''), name: e.name.replace(/\.zip$/, ''), subtitle: e.name.endsWith('.zip') ? 'ZIP' : lc('legacy'), variants });
        }
    }
    return families;
}
