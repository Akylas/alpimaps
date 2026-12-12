import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { patchEinkColor } from '../../scripts/massif-eink-color.mjs';
import { patchAppLayers } from '../../scripts/massif-app-layers.mjs';
import { patchAppRoutes } from '../../scripts/massif-app-routes.mjs';
import { SPRITES, decodePng } from '../../scripts/massif-eink-color-sprites.mjs';

// The app's own Massif rules (dev_assets/styles/massif/app-rules.mss) compiled the way
// app.webpack.config.js does: the package's CartoCSS, patched for color e-ink, plus the Alpimaps child, through css2xml.
// MASSIF_STYLES_DIR points at another build of @massif-maps/styles (a local dist/npm), e.g. to try
// a Massif PR before it is published.
// Not covered: a render. That the casing lines up on screen is a look at the map with `app_fast_roads` = 1.

const ROOT = resolve(__dirname, '../..');
const PACKAGE = process.env.MASSIF_STYLES_DIR ? resolve(process.env.MASSIF_STYLES_DIR) : join(ROOT, 'node_modules/@massif-maps/styles');
const CSS2XML = join(ROOT, 'node_modules/.bin/massif-style');
const PROJECTS = ['massif', 'alpimaps'];
// every class Massif outlines but the motorway, which the app rule leaves out as Massif's does
const CLASSES = ['trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service'];

const work = mkdtempSync(join(tmpdir(), 'massif-app-rules-'));
const xml: Record<string, string> = {};

function styleBlock(doc: string, name: string) {
    const start = doc.indexOf(`<Style name="${name}"`);
    return start < 0 ? '' : doc.slice(start, doc.indexOf('</Style>', start));
}

function styleBlocks(doc: string, pattern: RegExp) {
    return [...doc.matchAll(/<Style name="([^"]+)"/g)].filter((m) => pattern.test(m[1])).map((m) => styleBlock(doc, m[1]));
}

// a compiled value: the compiler hoists a repeated expression into <Define id>, and keeps `a ? a : a` where Massif's table has no variant
function attribute(doc: string, block: string, name: string) {
    let value = new RegExp(`(?<![\\w-])${name}="([^"]*)"`).exec(block)?.[1];
    const ref = value && /^@@(\w+)$/.exec(value)?.[1];
    if (ref) {
        value = new RegExp(`<Define id="${ref}" value="([^"]*)"`).exec(doc)?.[1];
    }
    return value?.replace(/\(\[\{'param::road_osm_low'\}\]=1 \? ([\d.]+) : \1\)/g, '$1');
}

const gapWidth = (doc: string, block: string) => attribute(doc, block, 'gap-width');

beforeAll(() => {
    const src = join(work, 'src');
    mkdirSync(src, { recursive: true });
    const flavour = join(PACKAGE, 'cartocss-iconfont');
    expect(existsSync(flavour), `no cartocss-iconfont in ${PACKAGE}`).toBe(true);
    cpSync(flavour, src, { recursive: true, filter: (p) => !/\/(iconfont|fonts)(\/|$)/.test(p) });
    // as the build does, before the app's own rules
    writeFileSync(join(src, 'style.mss'), patchAppRoutes(patchEinkColor(readFileSync(join(src, 'style.mss'), 'utf8'))));
    writeFileSync(join(src, 'project.json'), patchAppLayers(readFileSync(join(src, 'project.json'), 'utf8')));
    cpSync(join(ROOT, 'dev_assets/styles/massif'), src, { recursive: true });
    for (const name of PROJECTS) {
        execFileSync(CSS2XML, ['css2xml', join(src, `${name}.json`), join(work, `${name}.xml`)], { stdio: 'pipe' });
        xml[name] = readFileSync(join(work, `${name}.xml`), 'utf8');
    }
}, 120000);

afterAll(() => rmSync(work, { recursive: true, force: true }));

describe('the fast-road casing of app-rules.mss', () => {
    it('has the package its rules need: a width per road class in variables.mss', () => {
        const variables = readFileSync(join(work, 'src/variables.mss'), 'utf8');
        for (const cls of CLASSES) {
            expect(variables, `@road_width_${cls} missing: @massif-maps/styles is older than the release that adds it`).toContain(`@road_width_${cls}:`);
        }
    });

    for (const project of PROJECTS) {
        describe(project, () => {
            for (const cls of CLASSES) {
                it(`${cls}: sits outside the road, whose own width it takes`, () => {
                    const rule = styleBlock(xml[project], `transportation::app_fast_road_${cls}`);
                    expect(rule, `no app_fast_road_${cls} in the compiled ${project}`).not.toBe('');
                    // Massif's own casing of that class is drawn at the road's width
                    const own = styleBlocks(xml[project], /transportation::road_casing_b\d+$/).find((b) => b.includes(`[{'class'}]='${cls}'`));
                    const width = gapWidth(xml[project], own ?? '');
                    expect(width, `no road_casing for ${cls} in ${project}`).toBeTruthy();
                    const gap = gapWidth(xml[project], rule);
                    expect(gap?.startsWith(`${width}+`), `the gap is not the road's width plus its casing: ${gap}`).toBe(true);
                });
            }

            it('is off until the app sets app_fast_roads, and leaves motorways alone', () => {
                for (const cls of CLASSES) {
                    expect(styleBlock(xml[project], `transportation::app_fast_road_${cls}`)).toContain("[{'param::app_fast_roads'}]=1");
                }
                expect(styleBlock(xml[project], 'transportation::app_fast_road_motorway')).toBe('');
            });
        });
    }
});

describe('the bike arrows of app-rules.mss', () => {
    // a style name is the attachment; the compiled rules name the icon and the parameter gates. One per oneway_emphasis, like Massif's own
    const arrows: [string, string][] = [
        ['app_bike_oneway', 'bike-oneway-warn.png'],
        ['app_bike_oneway_reverse', 'bike-oneway-reverse-warn.png'],
        ['app_bike_oneway_both', 'bike-oneway-both-accent.png']
    ];
    const EMPHASIS = [0, 1, 2];

    for (const project of PROJECTS) {
        for (const [name, icon] of arrows) {
            for (const emphasis of EMPHASIS) {
                it(`${project}: ${name}_e${emphasis} draws ${icon} only in bike mode, for every class but the motorway`, () => {
                    const rule = styleBlock(xml[project], `transportation::${name}_e${emphasis}`);
                    expect(rule, `no ${name}_e${emphasis} in the compiled ${project}`).not.toBe('');
                    expect(rule).toContain("[{'param::travel_mode'}]=1");
                    expect(rule).toContain(`[{'param::app_oneway_emphasis'}]=${emphasis}`);
                    expect(rule).toContain(icon);
                    for (const cls of CLASSES) {
                        expect(rule).toContain(`[{'class'}]='${cls}'`);
                    }
                    expect(rule).not.toContain("='motorway'");
                });
            }
        }

        it(`${project}: every arrow icon is in the style folder`, () => {
            for (const [, icon] of arrows) {
                expect(existsSync(join(ROOT, 'dev_assets/styles/massif/icons', icon)), `${icon} missing`).toBe(true);
            }
        });
    }
});

describe('the color e-ink overlay of eink-color.mss', () => {
    const einkGate = ["[{'param::variant'}]='eink'", "[{'param::eink_color'}]=1"];
    const GRADES = ['grade1', 'grade2', 'grade3', 'grade4', 'grade5', 'unknown'];
    const TRAILS = ['t1', 't2', 't3', 't4', 't5'];
    // the road class, and the Massif attachment that fills it
    const ROADS: [string, string][] = [
        ['motorway', 'b7'],
        ['trunk', 'b6'],
        ['primary', 'b5']
    ];
    // the ski pistes of the Cairn tiles (`class` piste, with its `difficulty` or `type` nordic), by their color
    const PISTES: [string, string][] = [
        ['novice', 'rgb(31,154,69)'],
        ['easy', 'rgb(31,95,196)'],
        ['intermediate', 'rgb(214,36,31)'],
        ['advanced', 'rgb(0,0,0)'],
        ['nordic', 'rgb(240,138,0)']
    ];
    // the value at `zoom` of a linear(...) once compiled: its stop there
    const stopsAt = (value: string | undefined, zoom: number) => {
        const numbers = (value?.split("[{'view::zoom'}],")[1] ?? '').replace(/\)+$/, '').split(',').map(Number);
        const at = numbers.indexOf(zoom);
        return at < 0 ? Infinity : numbers[at + 1];
    };
    const ATTACHMENTS = [
        'water::eink_color_water',
        'water::eink_color_water_outline',
        'waterway::eink_color_waterway',
        'waterway::eink_color_waterway_intermittent',
        ...ROADS.map(([cls]) => `transportation::eink_color_road_${cls}`),
        ...GRADES.map((grade) => `transportation::eink_color_track_${grade}`),
        ...TRAILS.map((trail) => `transportation::eink_color_trail_${trail}`),
        'transportation::eink_color_ferry',
        'transportation::eink_color_aerialway',
        ...PISTES.map(([name]) => `transportation::eink_color_piste_${name}`),
        'landuse::eink_color_park',
        'landuse::eink_color_pitch',
        'landcover::eink_color_park'
    ];

    for (const project of PROJECTS) {
        describe(project, () => {
            it('declares eink_color, off', () => {
                expect(xml[project]).toContain('<StyleParameter name="eink_color" type="int" value="0" />');
            });

            for (const name of ATTACHMENTS) {
                it(`${name}: draws only on the e-ink variant with eink_color on`, () => {
                    const rule = styleBlock(xml[project], name);
                    expect(rule, `no ${name} in the compiled ${project}`).not.toBe('');
                    for (const gate of einkGate) {
                        expect(rule).toContain(gate);
                    }
                });
            }

            for (const [cls, massif] of ROADS) {
                it(`${cls}: the color is as wide as the road Massif draws`, () => {
                    const own = attribute(xml[project], styleBlock(xml[project], `transportation::road_${massif}`), 'stroke-width');
                    expect(own).toBeTruthy();
                    expect(attribute(xml[project], styleBlock(xml[project], `transportation::eink_color_road_${cls}`), 'stroke-width')).toBe(own);
                });
            }

            for (const grade of GRADES) {
                it(`track ${grade}: the edges are where Massif's are, and dashed as its grade`, () => {
                    const own = styleBlock(xml[project], `transportation::track_${grade}_casing`);
                    const overlay = styleBlock(xml[project], `transportation::eink_color_track_${grade}`);
                    expect(own, `no Massif casing for ${grade}`).not.toBe('');
                    expect(attribute(xml[project], overlay, 'stroke-dasharray')).toBe(attribute(xml[project], own, 'stroke-dasharray'));
                    // Massif's gap is the e-ink one on the e-ink variant, which is the overlay's
                    expect(attribute(xml[project], own, 'gap-width')).toContain(`='eink' ? ${attribute(xml[project], overlay, 'gap-width')} :`);
                });
            }

            for (const [name, color] of PISTES) {
                it(`piste ${name}: ${color}, from the zoom Cairn has pistes`, () => {
                    const rule = styleBlock(xml[project], `transportation::eink_color_piste_${name}`);
                    expect(attribute(xml[project], rule, 'stroke')).toBe(`{'${color}'}`);
                    // thin: under 3 at zoom 18, so as not to hide what the map draws beneath
                    expect(stopsAt(attribute(xml[project], rule, 'stroke-width'), 18), 'width of the line').toBeLessThanOrEqual(3);
                    expect(rule).toContain("[{'class'}]='piste'");
                    expect(rule).toContain("[{'param::show_pistes'}]=1");
                    expect(rule).toContain(name === 'nordic' ? "[{'type'}]='nordic'" : name === 'advanced' ? "[{'difficulty'}]='expert'" : `[{'difficulty'}]='${name}'`);
                    expect(/<MinScaleDenominator>([^<]*)</.exec(rule)?.[1]).toBe(/<MinScaleDenominator>([^<]*)</.exec(styleBlock(xml[project], 'transportation::eink_color_aerialway'))?.[1]);
                });
            }

            it('waterways: the color of the water they run in', () => {
                const water = attribute(xml[project], styleBlock(xml[project], 'water::eink_color_water'), 'fill');
                expect(water).toBeTruthy();
                for (const name of ['eink_color_waterway', 'eink_color_waterway_intermittent']) {
                    expect(attribute(xml[project], styleBlock(xml[project], `waterway::${name}`), 'stroke')).toBe(water);
                }
            });

            it("ferry: dashed as Massif's", () => {
                const own = attribute(xml[project], styleBlock(xml[project], 'transportation::ferry'), 'stroke-dasharray');
                expect(own).toBeTruthy();
                expect(attribute(xml[project], styleBlock(xml[project], 'transportation::eink_color_ferry'), 'stroke-dasharray')).toBe(own);
            });

            for (const trail of TRAILS) {
                it(`trail ${trail}: dashed as Massif's`, () => {
                    const own = attribute(xml[project], styleBlock(xml[project], `transportation::trail_${trail}`), 'stroke-dasharray');
                    expect(own).toBeTruthy();
                    expect(attribute(xml[project], styleBlock(xml[project], `transportation::eink_color_trail_${trail}`), 'stroke-dasharray')).toBe(own);
                });
            }
        });
    }
});

describe('the color e-ink patterns of eink-color.mss', () => {
    // [overlay, Massif's own, the sprite of the overlay, Massif's sprite of it]
    const PATTERNS: [string, string, string, string][] = [
        ['landcover::eink_color_wood_pattern', 'landcover::landcover_wood_pattern', 'wood', 'wood'],
        ['landcover::eink_color_scrub_pattern', 'landcover::landcover_scrub_sub_pattern', 'scrub', 'scrub'],
        ['landcover::eink_color_grass_pattern', 'landcover::landcover_grass_pattern', 'grass', 'grass'],
        ['landcover::eink_color_park_pattern', 'landcover::landcover_park_sub_pattern', 'park', 'park'],
        ['landcover::eink_color_golf_pattern', 'landcover::landcover_pitch_sub_pattern', 'golf', 'pitch'],
        ['landcover::eink_color_vineyard_pattern', 'landcover::landcover_vineyard_pattern', 'vineyard', 'vineyard'],
        ['landcover::eink_color_orchard_pattern', 'landcover::landcover_orchard_pattern', 'orchard', 'orchard'],
        ['landcover::eink_color_farmland_pattern', 'landcover::landcover_farmland_pattern', 'farmland', 'farmland'],
        ['landcover::eink_color_sand_pattern', 'landcover::landcover_sand_pattern', 'sand', 'sand'],
        ['landcover::eink_color_rock_pattern', 'landcover::landcover_rock_pattern', 'rock', 'rock'],
        ['landcover::eink_color_wetland_pattern', 'landcover::landcover_wetland_pattern', 'wetland', 'wetland'],
        ['landcover::eink_color_glacier_pattern', 'landcover::landcover_glacier_pattern', 'glacier', 'glacier'],
        ['landuse::eink_color_park_pattern', 'landuse::landuse_park_pattern', 'park', 'park'],
        ['landuse::eink_color_cemetery_pattern', 'landuse::landuse_cemetery_pattern', 'cemetery', 'cemetery'],
        ['landuse::eink_color_pitch_pattern', 'landuse::landuse_pitch_pattern', 'pitch', 'pitch'],
        ['water::eink_color_water_pattern', 'water::water_pattern', 'water', 'water']
    ];
    // what a filter selects, without the gates of the look and without the order its terms were written in
    const selection = (block: string) => {
        const filter = /<Filter>([^<]*)<\/Filter>/.exec(block)?.[1] ?? '';
        return filter
            .split(' and ')
            .filter((term) => !/param::(variant|eink_color)'\}\]=/.test(term))
            .map((term) =>
                term
                    .replace(/^\(|\)$/g, '')
                    .split(' or ')
                    .sort()
                    .join(' or ')
            )
            .sort();
    };
    const scales = (block: string) => [/<MinScaleDenominator>([^<]*)</.exec(block)?.[1], /<MaxScaleDenominator>([^<]*)</.exec(block)?.[1]];

    for (const project of PROJECTS) {
        describe(project, () => {
            for (const [name, own, sprite, massifSprite] of PATTERNS) {
                it(`${name}: the ${sprite} sprite in color, on the same features as Massif's, with eink_color only`, () => {
                    const rule = styleBlock(xml[project], name);
                    const massif = styleBlock(xml[project], own);
                    expect(rule, `no ${name} in the compiled ${project}`).not.toBe('');
                    expect(massif, `no ${own} in the compiled ${project}`).not.toBe('');
                    for (const gate of ["[{'param::variant'}]='eink'", "[{'param::eink_color'}]=1"]) {
                        expect(rule).toContain(gate);
                    }
                    expect(rule).toContain(`file="{'icons/pattern-${sprite}-eink-color.png'}"`);
                    expect(massif).toContain(`file="{'icons/pattern-${massifSprite}.png'}"`);
                    expect(selection(rule)).toEqual(selection(massif));
                    expect(scales(rule)).toEqual(scales(massif));
                });
            }
        });
    }

    describe('the sprites', () => {
        const massifIcons = join(PACKAGE, 'cartocss-iconfont/icons');
        for (const [name, source, hex] of SPRITES) {
            it(`pattern-${name}-eink-color.png: Massif's ${source} sprite, in ${hex}, with its alpha`, () => {
                const own = decodePng(readFileSync(join(massifIcons, `pattern-${source}.png`)));
                const colored = decodePng(readFileSync(join(ROOT, `dev_assets/styles/massif/icons/pattern-${name}-eink-color.png`)));
                expect([colored.width, colored.height]).toEqual([own.width, own.height]);
                for (let index = 0; index < own.pixels.length; index += 4) {
                    expect(colored.pixels[index + 3]).toBe(own.pixels[index + 3]);
                    expect([...colored.pixels.subarray(index, index + 3)]).toEqual([1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16)));
                }
            });
        }
    });
});

describe('the tracks of the e-ink look', () => {
    // [zoom, value] of an exponential(...) once compiled
    const stops = (value: string | undefined) => {
        const numbers = (value?.split("[{'view::zoom'}],")[1] ?? '').replace(/\)+$/, '').split(',').map(Number);
        return numbers.filter((_, index) => index % 2).map((width, index) => [numbers[index * 2], width]);
    };
    const einkBranch = (value: string | undefined) => /\? (exponential\([^)]*\)\)?) :/.exec(value ?? '')?.[1];

    for (const project of PROJECTS) {
        describe(project, () => {
            // the grade does not matter: all share the gap and the width
            const casing = () => styleBlock(xml[project], 'transportation::track_grade1_casing');
            const overlay = () => styleBlock(xml[project], 'transportation::eink_color_track_grade1');

            it("the white center and the gap between the edges are the other looks'", () => {
                const gap = stops(einkBranch(attribute(xml[project], casing(), 'gap-width')));
                expect(gap).toEqual([
                    [12, 0.6],
                    [15, 1.2],
                    [18, 3],
                    [22, 12]
                ]);
                expect(stops(einkBranch(attribute(xml[project], styleBlock(xml[project], 'transportation::track_fill'), 'stroke-width')))).toEqual(gap);
            });

            it('the halo clears what the edges of Massif and of the color draw, and little more', () => {
                const halo = stops(attribute(xml[project], styleBlock(xml[project], 'transportation::track_halo'), 'stroke-width'));
                const gap = stops(einkBranch(attribute(xml[project], casing(), 'gap-width')));
                const plain = stops(einkBranch(attribute(xml[project], casing(), 'stroke-width')));
                const color = stops(attribute(xml[project], overlay(), 'stroke-width'));
                expect(halo.length).toBe(4);
                halo.forEach(([zoom, width], index) => {
                    for (const edge of [plain, color]) {
                        const outside = gap[index][1] + 2 * edge[index][1];
                        expect(width, `at ${zoom}`).toBeGreaterThanOrEqual(outside);
                        expect(width, `at ${zoom}`).toBeLessThanOrEqual(outside + 1.5);
                    }
                });
            });
        });
    }

    for (const project of PROJECTS) {
        it(`${project}: the colored edges of a track are not narrower than Massif's, whose black they would show`, () => {
            const plain = stops(einkBranch(attribute(xml[project], styleBlock(xml[project], 'transportation::track_grade1_casing'), 'stroke-width')));
            const color = stops(attribute(xml[project], styleBlock(xml[project], 'transportation::eink_color_track_grade1'), 'stroke-width'));
            expect(plain).toEqual([
                [12, 0.9],
                [15, 1.5],
                [18, 2.4],
                [22, 4.2]
            ]);
            color.forEach(([zoom, width], index) => expect(width, `at ${zoom}`).toBeGreaterThanOrEqual(plain[index][1]));
        });

        describe(`${project}: the trails of the color look`, () => {
            const NARROW = "exponential(1.3,[{'view::zoom'}],12,0.9,15,1.5,18,2.6)";
            const trails = ['t1', 't2', 't3', 't4', 't5'];

            for (const trail of trails) {
                it(`${trail}: as wide as Massif's, with eink_color, so that its black does not show`, () => {
                    const own = attribute(xml[project], styleBlock(xml[project], `transportation::trail_${trail}`), 'stroke-width');
                    expect(attribute(xml[project], styleBlock(xml[project], `transportation::eink_color_trail_${trail}`), 'stroke-width')).toBe(NARROW);
                    expect(own).toContain(`[{'param::eink_color'}]=1 ? ${NARROW} :`);
                });
            }

            it('the halo is a little wider than the line, with eink_color only', () => {
                const halo = attribute(xml[project], styleBlock(xml[project], 'transportation::trail_halo'), 'stroke-width');
                expect(halo).toContain("[{'param::eink_color'}]=1 ? exponential(1.3,[{'view::zoom'}],12,2.1,15,2.7,18,3.8) : exponential(1.3,[{'view::zoom'}],12,2.96,15,4.24,18,6.16)");
            });
        });
    }

    it('stops where Massif no longer has the halo or the gap of a track, rather than keep the wide ones', () => {
        const massif = readFileSync(join(PACKAGE, 'cartocss-iconfont/style.mss'), 'utf8');
        expect(() => patchEinkColor(massif.replaceAll('::track_halo {', '::track_shade {'))).toThrow(/no line-width of track_halo/);
        expect(() => patchEinkColor(massif.replaceAll('::trail_halo {', '::trail_shade {'))).toThrow(/no line-width of trail_halo/);
        expect(() => patchEinkColor(massif.replaceAll('::trail_t4 {', '::trail_t4x {'))).toThrow(/no line-width of trail_t4/);
        expect(() => patchEinkColor(massif.replaceAll('::track_unknown_casing {', '::track_unknown_edge {'))).toThrow(/no line-gap-width of track_unknown_casing/);
    });
});

describe('the ski pistes of app-pistes.mss', () => {
    // the pistes of the Cairn tiles, off until the app sets show_pistes: every look but e-ink, which eink-color.mss has them for
    const NAMES = ['novice', 'easy', 'intermediate', 'advanced', 'nordic'];

    for (const project of PROJECTS) {
        describe(project, () => {
            it('declares show_pistes, off', () => {
                expect(xml[project]).toContain('<StyleParameter name="show_pistes" type="int" value="0" />');
            });

            for (const name of NAMES) {
                it(`${name}: a thin line of its own, only with show_pistes, out of e-ink`, () => {
                    const rule = styleBlock(xml[project], `transportation::app_piste_${name}`);
                    expect(rule, `no app_piste_${name} in the compiled ${project}`).not.toBe('');
                    expect(rule).toContain("[{'param::show_pistes'}]=1");
                    expect(rule).toContain("[{'param::variant'}]&lt;&gt;'eink'");
                    expect(rule).toContain("[{'class'}]='piste'");
                    expect(attribute(xml[project], rule, 'stroke-width')).toContain("[{'view::zoom'}]");
                    // the dash is the nordic ones'
                    expect(rule.includes('stroke-dasharray')).toBe(name === 'nordic');
                });
            }

            it('draws under the trails and the roads Massif draws, and the e-ink ones over them', () => {
                const at = (name: string) => xml[project].indexOf(`<Style name="${name}"`);
                expect(at('transportation::app_piste_novice')).toBeLessThan(at('transportation::road_b5'));
                expect(at('transportation::app_piste_novice')).toBeLessThan(at('transportation::trail_t1'));
                expect(at('transportation::eink_color_piste_novice')).toBeGreaterThan(at('transportation::trail_t1'));
            });

            it('leaves out the hikes and the ski tours, and the downhill pistes without difficulty', () => {
                for (const name of NAMES) {
                    const rule = styleBlock(xml[project], `transportation::app_piste_${name}`);
                    expect(rule).not.toContain("'hike'");
                    expect(rule).not.toContain("'skitour'");
                    expect(rule.includes("[{'type'}]='downhill'")).toBe(name !== 'nordic');
                }
            });
        });
    }
});

describe('the ski pistes of app-pistes.mss', () => {
    it('stops where Massif no longer has the layer the pistes go under', () => {
        expect(() => patchAppLayers('{"layers": ["transportation::road_b5"]}')).toThrow(/no "route"/);
        expect(() => patchAppLayers('{"layers": ["route", "transportation::road_b5"]}')).toThrow(/no "building"/);
        expect(() => patchAppLayers('{"layers": ["route", "building", "transportation::road_b5"]}')).toThrow(/no "transportation_name::road_shield_plate_major"/);
    });
});

describe('the color e-ink symbols of massif-eink-color.mjs', () => {
    for (const project of PROJECTS) {
        describe(project, () => {
            it('keeps the glyphs and the names of the POIs black with eink_color', () => {
                expect(xml[project]).not.toContain('poi-eink-ink');
            });

            it('draws the names of peaks and the springs in color with eink_color', () => {
                expect(xml[project]).toContain('rgb(154,52,18)');
                expect(styleBlock(xml[project], 'poi::poi_spring')).toContain("[{'param::eink_color'}]=1");
                expect(styleBlock(xml[project], 'poi::poi_spring_label')).toContain("[{'param::eink_color'}]=1");
            });
        });
    }

    it('has the sprites of the peaks and the saddles the app sets', () => {
        for (const sprite of ['peak-eink-color.png', 'saddle-eink-color.png']) {
            expect(existsSync(join(ROOT, 'dev_assets/styles/massif/icons', sprite)), `${sprite} missing`).toBe(true);
        }
    });

    it('stops where Massif no longer has what it patches, rather than lose the colors', () => {
        expect(() => patchEinkColor('#poi[zoom >= 1]::poi {\n  shield-fill: red;\n}')).toThrow(/no marker-fill of poi_spring/);
    });

    // [Massif attachment, plate colors, text color or null for Massif's black]
    const RED = 'rgb(214,36,31)';
    const ORANGE = 'rgb(240,138,0)';
    const YELLOW = 'rgb(255,212,0)';
    const GREEN = 'rgb(31,154,69)';
    const BLUE = 'rgb(31,95,196)';
    const WHITE = 'rgb(255,255,255)';
    const gated = (value: string | undefined) => {
        expect(value).toContain("[{'param::eink_color'}]=1");
        return value ?? '';
    };
    const SHIELDS: [string, string[], string | null][] = [
        ['road_exit_shield_mono', [RED, ORANGE, YELLOW], WHITE],
        ['road_shield_e_road_mono', [GREEN], WHITE],
        ['road_shield_plate_major_mono', [RED, ORANGE], WHITE],
        ['road_shield_plate_primary_mono', [YELLOW], null]
    ];
    const PLATES = ['t1', 't2', 't3', 't4', 't5', 't6'].flatMap((trail, index) => ['', '_bridleway'].map((kind): [string, string] => [`trail_${trail}_label${kind}`, index < 3 ? RED : BLUE]));

    for (const project of PROJECTS) {
        describe(`${project}: cliffs and shields`, () => {
            for (const name of ['cliff', 'cliff_teeth']) {
                it(`${name}: rust with eink_color, Massif's black without`, () => {
                    const stroke = gated(attribute(xml[project], styleBlock(xml[project], `mountain_peak::${name}`), 'stroke'));
                    expect(stroke).toContain('rgb(154,52,18)');
                    expect(stroke).toContain("[{'param::variant'}]='eink'");
                });
            }

            for (const [name, plates, text] of SHIELDS) {
                it(`${name}: a plate by the road's color, the outline black`, () => {
                    const block = styleBlock(xml[project], `transportation_name::${name}`);
                    expect(block, `no ${name} in the compiled ${project}`).not.toBe('');
                    const plate = gated(attribute(xml[project], block, 'background-fill'));
                    for (const color of plates) {
                        expect(plate).toContain(color);
                    }
                    const ink = attribute(xml[project], block, 'fill');
                    // black on yellow stays Massif's own
                    expect(text ? gated(ink) : ink).toContain(text ?? 'rgb(0,0,0)');
                    expect(attribute(xml[project], block, 'background-border-fill')).toBe("{'rgb(0,0,0)'}");
                });
            }

            for (const [name, color] of PLATES) {
                it(`${name}: a plate by the trail's color, on the e-ink variant with eink_color only`, () => {
                    const block = styleBlock(xml[project], `transportation::${name}`);
                    expect(block, `no ${name} in the compiled ${project}`).not.toBe('');
                    const plate = gated(attribute(xml[project], block, 'background-fill'));
                    expect(plate).toContain(color);
                    expect(plate).toContain("[{'param::variant'}]='eink'");
                    expect(gated(attribute(xml[project], block, 'fill'))).toContain(WHITE);
                    expect(attribute(xml[project], block, 'background-border-fill')).toBe("{'rgb(0,0,0)'}");
                });
            }
        });
    }

    it('stops where Massif no longer has the cliffs or a plate, rather than lose the colors', () => {
        const massif = readFileSync(join(PACKAGE, 'cartocss-iconfont/style.mss'), 'utf8');
        expect(() => patchEinkColor(massif.replaceAll('::cliff_teeth {', '::crag_teeth {'))).toThrow(/no line-color of cliff_teeth/);
        expect(() => patchEinkColor(massif.replaceAll('::trail_t3_label_bridleway {', '::trail_t3_bridle {'))).toThrow(/no text-background-fill of .*trail_t3_label_bridleway/);
    });
});

describe('the waymarked routes of app-routes.mss', () => {
    // the Cairn `route` layer: network 1 international to 4 local. Zoom as in the osm styles, color by network
    const MIN_ZOOM: Record<string, number[]> = { route_bicycle: [5, 6, 9, 10], route_hiking: [5, 8, 9, 10] };
    // a rule of a style: its scale denominators are the zoom gate, the largest one its first zoom (the compiler counts `zoom >= 9` as 2183915, a level up)
    const FIRST_ZOOM = (rule: string) => 1 + Math.round(Math.log2(559082264.028 / Number(/<MaxScaleDenominator>([^<]*)</.exec(rule)?.[1])));
    const rules = (doc: string, name: string) => [...styleBlock(doc, `route::${name}`).matchAll(/<Rule[\s\S]*?<\/Rule>/g)].map((match) => match[0]);
    const filterOf = (rule: string) => /<Filter>([^<]*)<\/Filter>/.exec(rule)?.[1] ?? '';

    for (const project of PROJECTS) {
        describe(project, () => {
            it('declares show_routes and routes_type, off and all', () => {
                expect(xml[project]).toContain('<StyleParameter name="show_routes" type="int" value="0" />');
                expect(xml[project]).toContain('<StyleParameter name="routes_type" type="int" value="0" />');
            });

            for (const [name, zooms] of Object.entries(MIN_ZOOM)) {
                it(`${name}: a rule per network, gated on show_routes, in every variant`, () => {
                    const found = rules(xml[project], name);
                    expect(found.length, `no ${name} rule in the compiled ${project}`).toBe(4);
                    found.forEach((rule) => {
                        expect(filterOf(rule)).toContain("[{'param::show_routes'}]=1");
                        expect(filterOf(rule)).not.toContain('variant');
                    });
                    expect(found.map(FIRST_ZOOM)).toEqual(zooms);
                });

                it(`${name}: the ink of e-ink`, () => {
                    expect(attribute(xml[project], rules(xml[project], name)[0], 'stroke')).toContain("[{'param::variant'}]='eink'");
                });
            }

            it('route_bicycle: the blue of its network where the symbol has no color', () => {
                const stroke = attribute(xml[project], rules(xml[project], 'route_bicycle')[0], 'stroke');
                for (const network of [1, 2, 3]) {
                    expect(stroke).toContain(`[{'network'}]=${network} ?`);
                }
                expect(new Set(stroke?.match(/rgb\(\d+,\d+,\d+\)/g)).size).toBeGreaterThanOrEqual(4);
            });

            it('route_hiking: a neutral slate where the symbol has no color, not one of the reds of the networks', () => {
                const stroke = attribute(xml[project], rules(xml[project], 'route_hiking')[0], 'stroke') ?? '';
                expect(stroke).not.toContain("[{'network'}]");
                // the fallback is what follows the last way color
                const fallback = stroke.slice(stroke.lastIndexOf(' : ') + 3, -2);
                const [red, green, blue] = (/rgb\((\d+),(\d+),(\d+)\)/.exec(fallback) ?? []).slice(1).map(Number);
                expect(Math.max(red, green, blue) - Math.min(red, green, blue), fallback).toBeLessThan(40);
            });

            for (const name of Object.keys(MIN_ZOOM)) {
                it(`${name}: the way color of the symbol, the color of its network where there is none`, () => {
                    const stroke = attribute(xml[project], rules(xml[project], name)[0], 'stroke') ?? '';
                    // the first segment of the osmc symbol, a table id (a number) having none
                    expect(stroke).toContain("[{'symbol'}].replace('^\\\\d+$','').replace('(:|_).*','')");
                    for (const way of ['red', 'blue', 'green', 'yellow', 'orange', 'purple', 'brown', 'black', 'gray']) {
                        expect(stroke, way).toContain(`='${way}'`);
                    }
                });

                it(`${name}: opaque, but for the lens that focuses a route`, () => {
                    for (const rule of rules(xml[project], name)) {
                        expect(attribute(xml[project], rule, 'stroke-opacity')).toBe("([{'param::route_focus'}]=1 ? 0.35 : 1)");
                    }
                });
            }

            it('draws over the roads, the trails and the pistes, and under the labels', () => {
                const layerAt = (style: string) => xml[project].indexOf(`<StyleName>${style}</StyleName>`);
                // the document lists the layers from the lowest to the topmost
                for (const under of ['transportation::road_b5', 'transportation::trail_t1', 'transportation::app_piste_novice', 'transportation::road_casing_b1']) {
                    expect(layerAt(under), under).toBeGreaterThan(-1);
                    expect(layerAt('route::route_hiking'), under).toBeGreaterThan(layerAt(under));
                    expect(layerAt('route::route_bicycle'), under).toBeGreaterThan(layerAt(under));
                }
                expect(layerAt('route::route_hiking')).toBeLessThan(layerAt('transportation_name::road_label_minor'));
            });

            it('draws over every road, bridge and casing, whichever its class: only the app overlays and the labels come after', () => {
                const styles = [...xml[project].matchAll(/<StyleName>([^<]+)<\/StyleName>/g)].map((match) => match[1]);
                const at = styles.indexOf('route::route_hiking');
                expect(at).toBeGreaterThan(-1);
                const over = styles.slice(at).filter((style) => /^transportation::/.test(style) && !/_label|^transportation::(app_|eink_color_)/.test(style));
                expect(over).toEqual([]);
                const under = styles.slice(0, at).filter((style) => /^transportation::(road|bridge|rail|tram|cycleway|trail|track)/.test(style));
                expect(under.length).toBeGreaterThan(50);
                expect(styles.lastIndexOf('route::route_bicycle')).toBeGreaterThan(styles.lastIndexOf('transportation::road_bridge_b7'));
            });

            it('highlights the route of selected_osmid: thicker, in a white casing', () => {
                expect(xml[project]).toContain('<StyleParameter name="selected_osmid" type="int" value="0" />');
                for (const name of Object.keys(MIN_ZOOM)) {
                    const rule = rules(xml[project], name)[0];
                    expect(attribute(xml[project], rule, 'stroke-width')).toContain("[{'param::selected_osmid'}]=[{'osmid'}]");
                    expect(attribute(xml[project], rule, 'border-width')).toContain("[{'param::selected_osmid'}]=[{'osmid'}]");
                }
            });

            describe('the ref of a route, on a plate along it', () => {
                const label = (doc: string) => rules(doc, 'route_label');

                it('is the route_shields switch, on', () => {
                    expect(xml[project]).toContain('<StyleParameter name="route_shields" type="int" value="1" />');
                    for (const rule of label(xml[project])) {
                        expect(filterOf(rule)).toContain("[{'param::show_routes'}]=1");
                        expect(filterOf(rule)).toContain("[{'param::route_shields'}]=1");
                        expect(filterOf(rule)).toContain("[{'ref'}]&lt;&gt;null");
                    }
                });

                it('is the ref, repeated along the line, with the plate in the color of the route', () => {
                    const [rule] = label(xml[project]);
                    // the text of the symbolizer is the ref
                    expect(rule).toContain(">[{'ref'}]</TextSymbolizer>");
                    expect(rule).toContain('placement="{\'billboard-line-repeat\'}"');
                    // a bike's plate is its color, and a hike's the other one
                    expect(attribute(xml[project], rule, 'background-border-fill') ?? '').toContain("[{'class'}]='bicycle'");
                });

                it('shows the longer routes first, and leaves each type to its own routes_type', () => {
                    const found = label(xml[project]);
                    // the compiler folds the rules of a zoom into the next one's: networks 1-2 from 11, 3 from 12, all from 14
                    const zooms = found.map(FIRST_ZOOM);
                    expect([Math.min(...zooms), Math.max(...zooms)]).toEqual([11, 14]);
                    expect(zooms).toContain(12);
                    const [first, second] = found;
                    expect(filterOf(first)).toContain("[{'param::routes_type'}]&lt;&gt;2");
                    expect(filterOf(first)).toContain("[{'class'}]='bicycle'");
                    expect(filterOf(first)).toContain("[{'network'}]&lt;=2");
                    expect(filterOf(second)).toContain("[{'param::routes_type'}]&lt;&gt;1");
                    expect(filterOf(second)).toContain("[{'class'}]&lt;&gt;'bicycle'");
                    // the local ones only from 14: none of the earlier rules has them
                    found.filter((rule) => FIRST_ZOOM(rule) < 14).forEach((rule) => expect(filterOf(rule)).not.toContain("[{'network'}]&gt;=4"));
                });

                it('sits with the labels, over the route and before the road shields', () => {
                    const styles = [...xml[project].matchAll(/<StyleName>([^<]+)<\/StyleName>/g)].map((match) => match[1]);
                    expect(styles.indexOf('route::route_label')).toBeGreaterThan(styles.lastIndexOf('route::route_hiking'));
                    expect(styles.indexOf('route::route_label')).toBeGreaterThan(styles.indexOf('transportation_name::road_shield_plate_major'));
                });
            });

            it('leaves each type to its own routes_type', () => {
                expect(filterOf(rules(xml[project], 'route_bicycle')[0])).toContain("[{'param::routes_type'}]&lt;&gt;2");
                expect(filterOf(rules(xml[project], 'route_hiking')[0])).toContain("[{'param::routes_type'}]&lt;&gt;1");
            });
        });
    }

    it('stops where Massif no longer has a route rule, rather than draw a second copy over the app', () => {
        const massif = readFileSync(join(PACKAGE, 'cartocss-iconfont/style.mss'), 'utf8');
        expect(patchAppRoutes(massif)).not.toContain('::route_hiking');
        expect(() => patchAppRoutes(massif.replaceAll('::route_hiking {', '::route_hike {'))).toThrow(/no ::route_hiking rule/);
        expect(() => patchAppRoutes(massif.replaceAll('::route_bicycle {', '::route_bike {'))).toThrow(/no ::route_bicycle rule/);
    });
});

describe('the gray roads of the e-ink look', () => {
    // Massif's e-ink roads turn white at zoom 13, with a thin grey edge that the screen drops: grey instead until 15
    const ROADS = ['b1', 'b2', 'b3', 'b4'].flatMap((cls) => [`road_${cls}`, `road_link_${cls}`]);
    const EDGES = ['b1', 'b2', 'b3', 'b4'].flatMap((cls) => [`road_casing_${cls}`, `road_link_casing_${cls}`]);

    // the arguments of the call that starts at `start`, split where its own parentheses are closed
    const callArguments = (value: string, start: number) => {
        const args: string[] = [];
        let depth = 0;
        let from = start;
        for (let index = start; index < value.length; index++) {
            if (value[index] === '(') {
                depth++;
            } else if (value[index] === ')') {
                if (depth === 0) {
                    args.push(value.slice(from, index));
                    break;
                }
                depth--;
            } else if (value[index] === ',' && depth === 0) {
                args.push(value.slice(from, index));
                from = index + 1;
            }
        }
        return args;
    };
    // the e-ink branch of a zoom table, by zoom: its value there
    const einkStops = (value: string | undefined, call: string) => {
        const marker = `='eink' ? ${call}[{'view::zoom'}],`;
        const start = (value ?? '').indexOf(marker);
        expect(start, `no e-ink ${call} in ${value}`).toBeGreaterThan(-1);
        const args = callArguments(value ?? '', start + marker.length);
        return new Map(args.flatMap((arg, index) => (index % 2 === 0 ? [[Number(arg), args[index + 1]] as const] : [])));
    };

    for (const project of PROJECTS) {
        describe(project, () => {
            for (const name of ROADS) {
                it(`${name}: stays grey up to zoom 15, white from 16`, () => {
                    const stops = einkStops(attribute(xml[project], styleBlock(xml[project], `transportation::${name}`), 'stroke'), 'linear(');
                    const grey = stops.get(12);
                    expect(grey).toContain("'rgb(");
                    expect(stops.get(15)).toBe(grey);
                    expect(stops.get(16)).toContain("0.3,'rgb(255,255,255)'");
                    expect(stops.has(13)).toBe(false);
                });
            }

            for (const name of EDGES) {
                it(`${name}: no edge up to zoom 15, then thinner than Massif's`, () => {
                    const stops = einkStops(attribute(xml[project], styleBlock(xml[project], `transportation::${name}`), 'stroke-width'), 'exponential(1.5,');
                    expect(Number(stops.get(15))).toBe(0);
                    expect(Number(stops.get(16))).toBeGreaterThan(0);
                    expect(Number(stops.get(16))).toBeLessThanOrEqual(1);
                    expect(Number(stops.get(22))).toBeLessThan(3.6);
                });
            }
        });
    }
});
