import { describe, expect, it } from 'vitest';
import { archiveRole, splitArchiveName } from './archives';

const roleOf = (fileName: string) => {
    const { baseName, extension } = splitArchiveName(fileName);
    return archiveRole(baseName, extension);
};

describe('archiveRole', () => {
    it.each(['routes.mbtiles', 'world_routes.mbtiles', 'rhone-alpes_routes.mbtiles', 'rhone_alpes_routes_2.mbtiles', 'rhone-alpes_routes_new.mbtiles'])('%s holds routes', (fileName) => {
        expect(roleOf(fileName)).toBe('routes');
    });

    it.each(['rhone-alpes.mbtiles', 'world.mbtiles', 'rhone-alpes.base.mbtiles', 'rhone-alpes_vanilla.mbtiles', 'crossroutes.mbtiles'])('%s is a base map', (fileName) => {
        expect(roleOf(fileName)).toBe('map');
    });

    it('keeps the other roles', () => {
        expect(roleOf('rhone-alpes_contours.pmtiles')).toBe('contours');
        expect(roleOf('rhone-alpes_bathymap.mbtiles')).toBe('bathymap');
        expect(roleOf('world_terrain.etiles')).toBe('terrain');
    });
});
