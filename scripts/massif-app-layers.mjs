#!/usr/bin/env node
// Where the app's own attachments sit in the draw order of Massif's `layers` (project.json). One a project does not name
// is drawn with the topmost entry of its source layer, over everything of it: the ski pistes (app-pistes.mss) belong under
// the trails, over the waymarked routes. `node scripts/massif-app-layers.mjs <project.json>` rewrites it in the copy of
// Massif's package the app builds from. Throws where Massif no longer has the entry they go before.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const BEFORE = 'route';
const PISTES = ['novice', 'easy', 'intermediate', 'advanced', 'nordic'].map((name) => `transportation::app_piste_${name}`);

/** `json` is Massif's project.json: `layers` lists the attachments from the topmost to the lowest. */
export function patchAppLayers(json) {
    const project = JSON.parse(json);
    const at = project.layers.indexOf(BEFORE);
    if (at < 0) {
        throw new Error(`massif-app-layers: no "${BEFORE}" in the layers of Massif's project`);
    }
    project.layers.splice(at, 0, ...PISTES);
    return JSON.stringify(project, null, 2);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    const file = process.argv[2];
    if (!file) {
        throw new Error('usage: massif-app-layers.mjs <project.json>');
    }
    writeFileSync(file, patchAppLayers(readFileSync(file, 'utf8')));
}
