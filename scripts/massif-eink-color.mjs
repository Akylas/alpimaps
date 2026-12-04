#!/usr/bin/env node
// Color e-ink for the symbols of Massif's style. Their e-ink color is written in, black, so no rule of
// eink-color.mss can change it (a property overridden on a Massif attachment repaints the features its filter
// leaves out). This reads it from tables and from the `eink_color` parameter instead, in the copy of Massif's
// style.mss the app builds from: POI glyphs and names by `poi-eink-ink*` (set by einkInkParameters in
// app/utils/massif.ts), springs, the names of peaks, and the cliffs. Peak and saddle sprites are tables Massif has.
// `node scripts/massif-eink-color.mjs <style.mss>`. Throws where Massif's style no longer has what it patches:
// the colors would go missing silently.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const COLOR = '([param::eink_color] = 1)';
const INK = `(${COLOR} ? ((get([param::poi-eink-ink-subclass], [subclass])) ?? ((get([param::poi-eink-ink-shelter_type], [shelter_type])) ?? ((get([param::poi-eink-ink], [class])) ?? @background))) : @background)`;
const RUST = '#9a3412';
const WATER = '#1f5fc4';
const WATER_INK = '#0b4f73';
const color = (hex) => `(${COLOR} ? ${hex} : @background)`;
const EINK_DAY = "(0.3, @background)";
const EINK_LABEL = "(0.3, @label)";

// [attachments, property, what the e-ink branch has, what it becomes]
const PATCHES = [
    [['poi'], 'shield-icon-fill', "([param::variant] = 'eink') ? @background :", `([param::variant] = 'eink') ? ${INK} :`],
    [['poi'], 'shield-fill', `linear([view::brightness], (0.25, @glacier_low), ${EINK_DAY})`, `linear([view::brightness], (0.25, @glacier_low), (0.3, ${INK}))`],
    [['poi_spring'], 'marker-fill', `linear([view::brightness], (0.25, @glacier_low), ${EINK_DAY})`, `linear([view::brightness], (0.25, @glacier_low), (0.3, ${color(WATER)}))`],
    [['poi_spring_label'], 'text-fill', `linear([view::brightness], (0.25, @glacier_low), ${EINK_DAY})`, `linear([view::brightness], (0.25, @glacier_low), (0.3, ${color(WATER_INK)}))`],
    [['peak_outdoor', 'peak_outdoor_minor'], 'shield-fill', `linear([view::brightness], (0.25, @text_fill_2), ${EINK_LABEL})`, `linear([view::brightness], (0.25, @text_fill_2), (0.3, (${COLOR} ? ${RUST} : @label)))`],
    [['cliff', 'cliff_teeth'], 'line-color', '(0.3, @line_stroke_7)', `(0.3, (${COLOR} ? ${RUST} : @line_stroke_7))`]
];

/** `css` is Massif's style.mss: one `#layer[filters]::attachment {` (or `%mixin {`) line, its properties, and a `}` line per rule. */
export function patchEinkColor(css) {
    const counts = new Map();
    let attachment = '';
    const lines = css.split('\n').map((line) => {
        // a `%poi {` mixin is what the POI rules share: their symbol is drawn from it
        const head = /^(?:#.*::|%)(\w+)\s*\{\s*$/.exec(line);
        if (head) {
            attachment = head[1];
            return line;
        }
        if (line.startsWith('}')) {
            attachment = '';
            return line;
        }
        const trimmed = line.trim();
        let patched = line;
        PATCHES.forEach(([attachments, property, from, to], index) => {
            if (attachments.includes(attachment) && trimmed.startsWith(`${property}:`) && patched.includes(from)) {
                counts.set(`${index}/${attachment}`, (counts.get(`${index}/${attachment}`) ?? 0) + 1);
                patched = patched.split(from).join(to);
            }
        });
        return patched;
    });
    PATCHES.forEach(([attachments, property, from], index) => {
        for (const name of attachments) {
            if (!counts.get(`${index}/${name}`)) {
                throw new Error(`massif-eink-color: no ${property} of ${name} with ${from}`);
            }
        }
    });
    return lines.join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    const file = process.argv[2];
    if (!file) {
        throw new Error('usage: massif-eink-color.mjs <style.mss>');
    }
    writeFileSync(file, patchEinkColor(readFileSync(file, 'utf8')));
}
