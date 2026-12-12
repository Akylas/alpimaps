#!/usr/bin/env node
// Color e-ink for the symbols of Massif's style. Their e-ink color is written in, black, so no rule of
// eink-color.mss can change it (a property overridden on a Massif attachment repaints the features its filter
// leaves out). This reads it from tables and from the `eink_color` parameter instead, in the copy of Massif's
// style.mss the app builds from: springs, the names of peaks, the cliffs, and the plates of the road shields and of the
// trail grades. Peak and saddle sprites are tables Massif has. The plates take the color of their road or trail
// in eink-color.mss (red, orange, yellow, green, blue, to keep in step).
// Not about color, so for the e-ink look with or without eink_color: the tracks. Massif doubles their gap for
// e-ink and draws a white halo around them that erased the map beside each: both are narrowed (gap 1.6 instead
// of 3.52 and halo 6.4 instead of 9.36 at zoom 15). Same for the roads from service to secondary: Massif turns their grey fill
// white at zoom 13 inside a thin grey edge the screen drops, they stay grey up to 15, and only then fade to white with a thinner edge.
// `node scripts/massif-eink-color.mjs <style.mss>`. Throws where Massif's style no longer has what it patches:
// the colors would go missing silently.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const COLOR = '([param::eink_color] = 1)';
const RUST = '#9a3412';
const [RED, ORANGE, YELLOW, GREEN, BLUE, WHITE] = ['#d6241f', '#f08a00', '#ffd400', '#1f9a45', '#1f5fc4', '#ffffff'];
const WATER = '#1f5fc4';
const WATER_INK = '#0b4f73';
const color = (hex) => `(${COLOR} ? ${hex} : @background)`;
const EINK_DAY = "(0.3, @background)";
const EINK_LABEL = "(0.3, @label)";
const PLATE = '@text_background_fill';
const INK_ON_PLATE = '@trail_background_border_fill';
// the plate of a road shield by its road's class, and its text: white on red, black on the rest, as Massif's
const ROAD_PLATE = `(${COLOR} ? (([class] = 'motorway') ? ${RED} : (([class] = 'trunk') ? ${ORANGE} : (([class] = 'primary') ? ${YELLOW} : ${PLATE}))) : ${PLATE})`;
const ROAD_TEXT = `(${COLOR} ? (([class] = 'motorway') ? ${WHITE} : ${INK_ON_PLATE}) : ${INK_ON_PLATE})`;
// the trail plates are drawn in every look, so the e-ink one is part of the gate
const trailPlate = (hex) => `(${COLOR} ? (([param::variant] = 'eink') ? ${hex} : ${PLATE}) : ${PLATE})`;
const trailAttachments = (grades) => grades.flatMap((grade) => [`trail_t${grade}_label`, `trail_t${grade}_label_bridleway`]);

// a track at zoom 12, 15, 18 and 22: its white center and the gap between its edges, and the halo around it
const TRACK_GAP = '(12, 1.6), (15, 3.5200000000000005), (18, 8), (22, 32)';
const TRACK_HALO = '(12, 5.84), (15, 9.36), (18, 15.760000000000002), (22, 43.6)';
const TRACK_EDGE = '(12, 1.1199999999999999), (15, 1.92), (18, 2.8800000000000003), (22, 4.800000000000001)';
// a trail at zoom 12, 15 and 18, and the halo around it: slimmer with eink_color, which draws the trail again over Massif's
const TRAIL_WIDTH = 'exponential(1.3, [view::zoom], (12, 0.96), (15, 2.2399999999999998), (18, 4.16))';
const TRAIL_HALO = 'exponential(1.3, [view::zoom], (12, 2.96), (15, 4.24), (18, 6.16))';
const slimmer = (from, stops) => `(${COLOR} ? exponential(1.3, [view::zoom], ${stops}) : ${from})`;
// a road's fill at zoom 12 and 13: grey, then white. The service and minor roads' grey is not the other classes'
const ROAD_GREY = (dark, light) => `linear([view::brightness], (0.25, @road_stroke${dark}), (0.3, @road_stroke${light}))`;
const ROAD_WHITE = 'linear([view::brightness], (0.25, @background), (0.3, @glacier_low))';
const roadFade = (grey) => [`(12, ${grey}), (13, ${ROAD_WHITE})`, `(12, ${grey}), (15, ${grey}), (16, ${ROAD_WHITE})`];
// the edge of a road, 0 at zoom 12 then growing to 1.44 at 14 and 3.6 at 22
const ROAD_EDGE = ['(12, 0), (14, 1.4400000000000002), (22, 3.6)', '(12, 0), (15, 0), (16, 0.9), (22, 2.2)'];
const roadAttachments = (prefixes, classes) => classes.flatMap((cls) => prefixes.map((prefix) => `${prefix}_${cls}`));
const TRACK_EDGES = [1, 2, 3, 4, 5].map((grade) => `track_grade${grade}_casing`).concat('track_unknown_casing');

// [attachments, property, what the e-ink branch has, what it becomes]
const PATCHES = [
    [['poi_spring'], 'marker-fill', `linear([view::brightness], (0.25, @glacier_low), ${EINK_DAY})`, `linear([view::brightness], (0.25, @glacier_low), (0.3, ${color(WATER)}))`],
    [['poi_spring_label'], 'text-fill', `linear([view::brightness], (0.25, @glacier_low), ${EINK_DAY})`, `linear([view::brightness], (0.25, @glacier_low), (0.3, ${color(WATER_INK)}))`],
    [['peak_outdoor', 'peak_outdoor_minor'], 'shield-fill', `linear([view::brightness], (0.25, @text_fill_2), ${EINK_LABEL})`, `linear([view::brightness], (0.25, @text_fill_2), (0.3, (${COLOR} ? ${RUST} : @label)))`],
    [['cliff', 'cliff_teeth'], 'line-color', '(0.3, @line_stroke_7)', `(0.3, (${COLOR} ? ${RUST} : @line_stroke_7))`],
    [['road_exit_shield_mono', 'road_shield_plate_major_mono', 'road_shield_plate_primary_mono'], 'text-background-fill', PLATE, ROAD_PLATE],
    [['road_exit_shield_mono', 'road_shield_plate_major_mono'], 'text-fill', INK_ON_PLATE, ROAD_TEXT],
    [['road_shield_e_road_mono'], 'text-background-fill', PLATE, `(${COLOR} ? ${GREEN} : ${PLATE})`],
    [['road_shield_e_road_mono'], 'text-fill', INK_ON_PLATE, `(${COLOR} ? ${WHITE} : ${INK_ON_PLATE})`],
    [trailAttachments([1, 2, 3]), 'text-background-fill', PLATE, trailPlate(RED)],
    [trailAttachments([1, 2, 3]), 'text-fill', '(0.3, @road_label)', `(0.3, (${COLOR} ? ${WHITE} : @road_label))`],
    [trailAttachments([4, 5, 6]), 'text-background-fill', PLATE, trailPlate(BLUE)],
    [trailAttachments([4, 5, 6]), 'text-fill', '(0.3, @rail_emphasis)', `(0.3, (${COLOR} ? ${WHITE} : @rail_emphasis))`],
    [TRACK_EDGES, 'line-gap-width', TRACK_GAP, '(12, 0.6), (15, 1.2), (18, 3), (22, 12)'],
    [TRACK_EDGES, 'line-width', TRACK_EDGE, '(12, 0.9), (15, 1.5), (18, 2.4), (22, 4.2)'],
    [['track_fill'], 'line-width', TRACK_GAP, '(12, 0.6), (15, 1.2), (18, 3), (22, 12)'],
    [['track_halo'], 'line-width', TRACK_HALO, '(12, 3.6), (15, 5.4), (18, 9.2), (22, 21.8)'],
    [['trail_t1', 'trail_t2', 'trail_t3', 'trail_t4', 'trail_t5'], 'line-width', TRAIL_WIDTH, slimmer(TRAIL_WIDTH, '(12, 0.9), (15, 1.5), (18, 2.6)')],
    [roadAttachments(['road', 'road_link'], ['b1', 'b2']), 'line-color', ...roadFade(ROAD_GREY('_3', '_4'))],
    [roadAttachments(['road', 'road_link'], ['b3', 'b4']), 'line-color', ...roadFade(ROAD_GREY('', '_2'))],
    [roadAttachments(['road_casing', 'road_link_casing'], ['b1', 'b2', 'b3', 'b4']), 'line-width', ...ROAD_EDGE],
    [['trail_halo'], 'line-width', TRAIL_HALO, slimmer(TRAIL_HALO, '(12, 2.1), (15, 2.7), (18, 3.8)')]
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
