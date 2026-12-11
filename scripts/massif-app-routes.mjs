#!/usr/bin/env node
// Takes Massif's two route rules out of its style.mss: they draw every route from zoom 9 in one color, in no variant
// but outdoor and topo, with no switch. app-routes.mss draws them again under the same attachments (`route_bicycle`,
// `route_hiking`, which project.json already lists), gated on `show_routes`.
// `node scripts/massif-app-routes.mjs <style.mss>`. Throws where Massif's style no longer has them: the app's would be
// drawn under a second copy.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RULES = ['route_bicycle', 'route_hiking'];

/** `mss` is Massif's style.mss. */
export function patchAppRoutes(mss) {
    return RULES.reduce((patched, name) => {
        const rule = new RegExp(`^#route\\[[^\\n]*::${name} \\{\\n(?:  [^\\n]*\\n)*\\}\\n`, 'm');
        if (!rule.test(patched)) {
            throw new Error(`massif-app-routes: no ::${name} rule in Massif's style.mss`);
        }
        return patched.replace(rule, '');
    }, mss);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    const file = process.argv[2];
    if (!file) {
        throw new Error('usage: massif-app-routes.mjs <style.mss>');
    }
    writeFileSync(file, patchAppRoutes(readFileSync(file, 'utf8')));
}
