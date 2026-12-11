#!/usr/bin/env node
// Where the app's own attachments sit in the draw order of Massif's `layers` (project.json). One a project does not name
// is drawn with the topmost entry of its source layer, over everything of it: the ski pistes (app-pistes.mss) belong under
// the trails, where the waymarked routes were. The routes themselves (app-routes.mss) are lifted over every road, trail
// and piste, the buildings and the boundaries, under the labels. `node scripts/massif-app-layers.mjs <project.json>` rewrites it in the copy of
// Massif's package the app builds from. Throws where Massif no longer has the entry they go before.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const BEFORE = 'route';
// the routes go just over this one, the first entry under the labels: over the buildings, the roads, the trails and the pistes
const ROUTES_UNDER = 'building';
// their ref plates are labels: with the others, before the road shields
const LABEL_BEFORE = 'transportation_name::road_shield_plate_major';
const ROUTE_LABEL = 'route::route_label';
const PISTES = ['novice', 'easy', 'intermediate', 'advanced', 'nordic'].map((name) => `transportation::app_piste_${name}`);

/** `json` is Massif's project.json: `layers` lists the attachments from the topmost to the lowest. */
export function patchAppLayers(json) {
    const project = JSON.parse(json);
    const at = project.layers.indexOf(BEFORE);
    if (at < 0) {
        throw new Error(`massif-app-layers: no "${BEFORE}" in the layers of Massif's project`);
    }
    project.layers.splice(at, 0, ...PISTES);
    project.layers.splice(project.layers.indexOf(BEFORE), 1);
    const top = project.layers.indexOf(ROUTES_UNDER);
    if (top < 0) {
        throw new Error(`massif-app-layers: no "${ROUTES_UNDER}" in the layers of Massif's project`);
    }
    project.layers.splice(top, 0, BEFORE);
    const label = project.layers.indexOf(LABEL_BEFORE);
    if (label < 0) {
        throw new Error(`massif-app-layers: no "${LABEL_BEFORE}" in the layers of Massif's project`);
    }
    project.layers.splice(label, 0, ROUTE_LABEL);
    return JSON.stringify(project, null, 2);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    const file = process.argv[2];
    if (!file) {
        throw new Error('usage: massif-app-layers.mjs <project.json>');
    }
    writeFileSync(file, patchAppLayers(readFileSync(file, 'utf8')));
}
