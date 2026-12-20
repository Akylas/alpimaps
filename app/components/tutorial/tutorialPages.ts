import { convertElevation, formatDistance, formatDuration } from '~/helpers/formatter';

export type GestureKind = 'tap' | 'longPress' | 'swipe' | 'drag';

interface Box {
    x: number;
    y: number;
    width: number;
    height: number;
}

export type TutorialPart =
    | (Box & { kind: 'card'; radius?: number })
    | (Box & { kind: 'pill'; icon?: string; labelKey?: string; selected?: boolean; primary?: boolean })
    | (Box & { kind: 'fab'; icon: string; primary?: boolean })
    | (Box & { kind: 'block'; icon: string })
    | (Box & { kind: 'icon'; icon: string })
    | (Box & { kind: 'text'; textKey?: string; textFn?: () => string; text?: string; bold?: boolean; muted?: boolean; size?: number })
    | (Box & { kind: 'divider' })
    | (Box & { kind: 'bars'; values: number[] })
    | (Box & { kind: 'meter'; value: number })
    | (Box & { kind: 'road'; angle: number });

/** Strings: `gesture_<id>_title` and `gesture_<id>_desc`. */
export interface TutorialZone extends Box {
    id: string;
    gesture: GestureKind;
    /** the zone is left out when it returns false */
    enabled?: () => boolean;
}

/** Strings: `tutorial_page_<id>`. Coordinates are in a 300x430 schematic screen. */
export interface TutorialPage {
    id: string;
    parts: TutorialPart[];
    zones: TutorialZone[];
}

export const SCREEN_WIDTH = 300;
export const SCREEN_HEIGHT = 430;

const card = (x: number, y: number, width: number, height: number, radius?: number): TutorialPart => ({ kind: 'card', x, y, width, height, radius });
const pill = (x: number, y: number, width: number, height: number, options: { icon?: string; labelKey?: string; selected?: boolean; primary?: boolean } = {}): TutorialPart => ({
    kind: 'pill',
    x,
    y,
    width,
    height,
    ...options
});
const fab = (x: number, y: number, icon: string, primary = false, size = 36): TutorialPart => ({ kind: 'fab', x, y, width: size, height: size, icon, primary });
const icon = (x: number, y: number, name: string, size = 22): TutorialPart => ({ kind: 'icon', x, y, width: size, height: size, icon: name });
const text = (x: number, y: number, width: number, value: string | (() => string), options: { bold?: boolean; muted?: boolean; key?: boolean; size?: number } = {}): TutorialPart => ({
    kind: 'text',
    x,
    y,
    width,
    height: (options.size ?? 12) + 8,
    bold: options.bold,
    muted: options.muted,
    size: options.size,
    ...(typeof value === 'function' ? { textFn: value } : options.key ? { textKey: value } : { text: value })
});
const block = (x: number, y: number, size: number, name: string): TutorialPart => ({ kind: 'block', x, y, width: size, height: size, icon: name });
const divider = (x: number, y: number, width: number): TutorialPart => ({ kind: 'divider', x, y, width, height: 1 });
const road = (x: number, y: number, width: number, angle: number): TutorialPart => ({ kind: 'road', x, y, width, height: 5, angle });
const zone = (id: string, gesture: GestureKind, x: number, y: number, width: number, height: number, enabled?: () => boolean): TutorialZone => ({ id, gesture, x, y, width, height, enabled });

const mapBackground = [road(-20, 150, 340, 10), road(60, 230, 300, -35), road(100, 40, 260, 70)];

// cards stay clear of the screen's rounded corners: the frame does not clip its children to them
export const tutorialPages: TutorialPage[] = [
    {
        id: 'map',
        parts: [
            ...mapBackground,
            card(10, 8, 42, 42, 21),
            icon(20, 18, 'mdi-magnify'),
            card(248, 8, 42, 42, 21),
            icon(258, 18, 'mdi-dots-vertical'),
            card(10, 58, 36, 178, 18),
            icon(17, 66, 'mdi-fullscreen', 24),
            icon(17, 100, 'mdi-video-3d', 24),
            icon(17, 134, 'mdi-chart-line', 24),
            icon(17, 168, 'mdi-routes', 24),
            icon(17, 202, 'mdi-train-bus', 24),
            fab(10, 300, 'mdi-format-list-checkbox'),
            fab(10, 342, 'mdi-layers'),
            card(250, 296, 44, 90, 22),
            icon(254, 305, 'mdi-bike', 36),
            fab(254, 342, 'mdi-crosshairs-gps', true),
            card(60, 372, 180, 44, 14),
            icon(72, 384, 'mdi-speedometer', 20),
            text(96, 386, 60, 'speed', { key: true, muted: true }),
            icon(158, 384, 'mdi-terrain', 20),
            text(182, 386, 54, 'altitude', { key: true, muted: true })
        ],
        zones: [
            zone('menu', 'longPress', 248, 8, 44, 42),
            zone('side_buttons', 'longPress', 6, 54, 44, 144),
            zone('transit_lines', 'longPress', 6, 198, 44, 38),
            zone('follow', 'longPress', 250, 338, 44, 44),
            zone('travel_mode', 'tap', 250, 296, 44, 44),
            zone('style', 'longPress', 6, 338, 44, 44),
            zone('speed_panel', 'swipe', 56, 368, 188, 52),
            zone('map_press', 'longPress', 100, 180, 100, 80)
        ]
    },
    {
        id: 'layers',
        parts: [
            ...mapBackground,
            card(4, 110, 292, 316, 20),
            text(16, 122, 200, 'layers', { key: true, bold: true }),
            pill(16, 152, 88, 28, { icon: 'mdi-chart-line', labelKey: 'contours', selected: true }),
            pill(110, 152, 94, 28, { icon: 'mdi-home-city', labelKey: 'buildings' }),
            pill(210, 152, 74, 28, { icon: 'mdi-rotate-orbit', labelKey: 'pitch' }),
            card(10, 196, 280, 72),
            icon(16, 220, 'mdi-drag-vertical', 24),
            text(50, 208, 150, 'hillshade_strength', { key: true, bold: true }),
            { kind: 'meter', x: 50, y: 244, width: 130, height: 6, value: 0.7 },
            icon(250, 222, 'mdi-tune-variant', 24),
            card(10, 278, 280, 72),
            icon(16, 302, 'mdi-drag-vertical', 24),
            text(50, 290, 150, 'hybrid_imagery', { key: true, bold: true }),
            { kind: 'meter', x: 50, y: 326, width: 130, height: 6, value: 0.4 },
            icon(250, 304, 'mdi-tune-variant', 24)
        ],
        zones: [
            zone('map_options', 'longPress', 10, 148, 278, 36),
            zone('reorder', 'drag', 12, 206, 40, 52, () => __ANDROID__),
            zone('layer_options', 'longPress', 56, 200, 184, 64),
            zone('layer_swipe', 'swipe', 10, 278, 280, 72),
            zone('page_back', 'swipe', 4, 358, 90, 62)
        ]
    },
    {
        id: 'place',
        parts: [
            ...mapBackground,
            card(4, 170, 292, 256, 20),
            card(12, 180, 276, 52),
            text(24, 186, 200, 'peak', { key: true, bold: true }),
            text(24, 208, 200, () => convertElevation(2642), { muted: true }),
            pill(12, 240, 41, 40, { icon: 'mdi-information-outline' }),
            pill(59, 240, 41, 40, { icon: 'mdi-bookmark' }),
            pill(106, 240, 41, 40, { icon: 'mdi-navigation', primary: true }),
            pill(153, 240, 41, 40, { icon: 'mdi-chart-line' }),
            pill(200, 240, 41, 40, { icon: 'ph-globe-hemisphere-west' }),
            pill(247, 240, 41, 40, { icon: 'mdi-cloud' }),
            card(12, 292, 276, 86),
            { kind: 'bars', x: 24, y: 304, width: 252, height: 62, values: [20, 28, 26, 40, 52, 48, 60, 72, 66, 80, 92, 84, 70, 62, 54, 60, 48, 36, 30, 24] },
            card(12, 386, 276, 36),
            pill(20, 390, 84, 28, { icon: 'mdi-phone-outline', labelKey: 'phone' }),
            pill(110, 390, 84, 28, { icon: 'ph-globe-hemisphere-west', labelKey: 'website' })
        ],
        zones: [
            zone('place_swipe', 'swipe', 10, 178, 280, 56),
            zone('info', 'longPress', 10, 238, 45, 44),
            zone('navigate', 'longPress', 104, 238, 45, 44),
            zone('elevation', 'longPress', 151, 238, 45, 44),
            zone('web', 'longPress', 198, 238, 45, 44),
            zone('weather', 'longPress', 245, 238, 45, 44, () => __ANDROID__),
            zone('chart', 'drag', 10, 290, 280, 90),
            zone('contact_copy', 'longPress', 18, 388, 180, 32)
        ]
    },
    {
        id: 'results',
        parts: [
            ...mapBackground,
            { kind: 'icon', x: 70, y: 60, width: 26, height: 26, icon: 'mdi-map-marker' },
            { kind: 'icon', x: 190, y: 90, width: 26, height: 26, icon: 'mdi-map-marker' },
            { kind: 'icon', x: 130, y: 140, width: 34, height: 34, icon: 'mdi-map-marker' },
            card(16, 262, 120, 32, 16),
            text(28, 270, 100, 'Pizza · 2 / 12', { bold: true }),
            card(16, 302, 268, 116, 20),
            text(30, 312, 200, 'Pizza', { bold: true }),
            pill(30, 366, 90, 38, { icon: 'mdi-bookmark', labelKey: 'save', primary: true })
        ],
        zones: [zone('results_pin', 'tap', 52, 40, 70, 64), zone('results_pill', 'tap', 12, 258, 128, 40), zone('results_swipe', 'swipe', 12, 302, 276, 116)]
    },
    {
        id: 'route_sheet',
        parts: [
            ...mapBackground,
            card(4, 150, 292, 276, 20),
            icon(14, 158, 'mdi-routes', 20),
            text(42, 160, 200, 'routes', { key: true, bold: true }),
            card(12, 192, 134, 34, 10),
            icon(18, 200, 'mdi-arrow-left-right', 16),
            text(36, 198, 100, () => formatDistance(27100), { bold: true, size: 11 }),
            card(152, 192, 136, 34, 10),
            icon(158, 200, 'mdi-timer-outline', 16),
            text(176, 198, 100, () => formatDuration(8460), { bold: true, size: 11 }),
            pill(12, 236, 84, 28, { icon: 'mdi-routes', labelKey: 'lens_overview' }),
            pill(102, 236, 84, 28, { icon: 'mdi-slope-uphill', labelKey: 'lens_climbs', selected: true }),
            pill(192, 236, 84, 28, { icon: 'mdi-road-variant', labelKey: 'lens_surface' }),
            card(14, 274, 90, 26, 13),
            icon(20, 277, 'mdi-slope-uphill', 18),
            icon(260, 274, 'mdi-chevron-right', 24),
            card(12, 308, 276, 110),
            { kind: 'bars', x: 24, y: 320, width: 252, height: 86, values: [20, 26, 34, 44, 56, 70, 86, 96, 80, 62, 48, 40, 52, 66, 60, 44, 32, 28, 36, 30] }
        ],
        zones: [
            zone('route_icon', 'tap', 8, 152, 196, 34),
            zone('sheet_collapse', 'drag', 206, 152, 86, 34),
            zone('time_tile', 'tap', 150, 190, 138, 38),
            zone('lens_menu', 'longPress', 102, 236, 84, 28),
            zone('lens_more', 'tap', 10, 270, 280, 34)
        ]
    },
    {
        id: 'route_page',
        parts: [
            icon(10, 12, 'mdi-arrow-left', 24),
            text(42, 14, 120, 'routes', { key: true, bold: true }),
            icon(274, 12, 'mdi-dots-vertical', 22),
            card(0, 46, 300, 130, 0),
            icon(140, 100, 'mdi-map-marker-path', 28),
            card(12, 186, 84, 34, 10),
            icon(18, 194, 'mdi-arrow-left-right', 16),
            text(36, 192, 60, () => formatDistance(27100), { bold: true, size: 11 }),
            card(102, 186, 84, 34, 10),
            icon(108, 194, 'mdi-timer-outline', 16),
            text(126, 192, 60, () => formatDuration(8460), { bold: true, size: 11 }),
            card(192, 186, 96, 34, 10),
            icon(198, 194, 'mdi-arrow-top-right', 16),
            text(216, 192, 70, () => convertElevation(1180), { bold: true, size: 11 }),
            card(12, 230, 276, 110),
            ...[0, 1, 2, 3, 4, 5, 6].map((index): TutorialPart => card(20 + index * 38, 242, 34, 50, 8)),
            { kind: 'bars', x: 24, y: 304, width: 252, height: 28, values: [10, 10, 10, 20, 40, 70, 90] },
            card(12, 346, 62, 20, 10),
            icon(18, 348, 'mdi-weather-sunset-down', 16),
            card(80, 346, 62, 20, 10),
            icon(86, 348, 'mdi-moon-waning-crescent', 16),
            pill(150, 376, 138, 44, { icon: 'mdi-clock-outline', selected: true })
        ],
        zones: [zone('sun_chip', 'tap', 8, 342, 138, 28), zone('when_now', 'longPress', 146, 372, 146, 52)]
    },
    {
        id: 'routes',
        parts: [
            ...mapBackground,
            card(0, 0, 300, 206, 22),
            icon(10, 10, 'mdi-arrow-left', 24),
            pill(46, 8, 34, 30, { icon: 'mdi-car' }),
            pill(82, 8, 34, 30, { icon: 'mdi-motorbike' }),
            pill(118, 8, 92, 30, { icon: 'mdi-walk', labelKey: 'walk', selected: true }),
            pill(212, 8, 34, 30, { icon: 'mdi-bike' }),
            pill(248, 8, 34, 30, { icon: 'mdi-train' }),
            icon(6, 50, 'mdi-circle-slice-8', 20),
            card(30, 48, 214, 26, 13),
            icon(6, 76, 'mdi-circle-small', 20),
            card(30, 78, 214, 26, 13),
            icon(252, 62, 'mdi-swap-vertical', 24),
            pill(10, 114, 64, 28, { icon: 'mdi-terrain', selected: true }),
            pill(80, 114, 64, 28, { icon: 'mdi-road-variant' }),
            pill(150, 114, 64, 28, { icon: 'mdi-cash' }),
            pill(220, 114, 64, 28, { icon: 'mdi-weight' }),
            pill(10, 152, 170, 34, { labelKey: 'get_route', primary: true }),
            pill(186, 152, 34, 34, { icon: 'mdi-undo' }),
            pill(224, 152, 34, 34, { icon: 'mdi-dots-vertical' }),
            { kind: 'meter', x: 134, y: 196, width: 32, height: 4, value: 1 },
            road(63, 271, 190, -30),
            icon(62, 322, 'mdi-map-marker', 28),
            icon(240, 232, 'mdi-flag-checkered', 28)
        ],
        zones: [
            zone('profile', 'longPress', 118, 4, 92, 38),
            zone('route_options', 'longPress', 6, 110, 284, 36),
            zone('recompute', 'longPress', 6, 148, 176, 42),
            zone('panel_handle', 'swipe', 6, 186, 288, 20),
            zone('route_drag', 'drag', 110, 263, 100, 60),
            zone('waypoint', 'longPress', 100, 332, 120, 64)
        ]
    },
    {
        id: 'journeys',
        parts: [
            ...mapBackground,
            card(0, 150, 300, 280, 22),
            icon(10, 160, 'mdi-arrow-left', 24),
            text(46, 162, 180, 'journeys', { key: true, bold: true, size: 15 }),
            pill(10, 196, 84, 28, { icon: 'mdi-clock-outline', labelKey: 'now' }),
            pill(100, 196, 110, 28, { icon: 'mdi-clock-outline', labelKey: 'depart_at' }),
            ...[0, 1].flatMap((index): TutorialPart[] => [
                text(16, 236 + index * 92, 140, () => (index ? '18:33 → 20:05' : '18:25 → 19:45'), { bold: true, size: 14 }),
                { kind: 'meter', x: 16, y: 266 + index * 92, width: 268, height: 12, value: index ? 0.6 : 1 },
                text(16, 284 + index * 92, 200, () => formatDuration(index ? 5520 : 4800), { muted: true, size: 11 })
            ])
        ],
        zones: [zone('journey_now', 'longPress', 6, 192, 92, 36), zone('journey_menu', 'longPress', 6, 232, 288, 84)]
    },
    {
        id: 'navigation',
        parts: [
            ...mapBackground,
            card(8, 8, 284, 96),
            block(18, 16, 52, 'mdi-arrow-top-right'),
            text(82, 20, 120, () => formatDistance(200), { bold: true, size: 20 }),
            text(82, 46, 120, 'navigation_then', { key: true, muted: true }),
            text(222, 18, 60, '4.2', { bold: true, size: 20 }),
            text(222, 42, 60, 'speed', { key: true, muted: true, size: 11 }),
            divider(8, 72, 284),
            text(18, 80, 40, 'navigation_then', { key: true, muted: true, size: 11 }),
            icon(60, 79, 'mdi-arrow-left-top', 16),
            text(82, 80, 100, () => formatDistance(450), { bold: true, size: 11 }),
            fab(250, 116, 'mdi-navigation', false, 40),
            fab(250, 164, 'mdi-crosshairs-gps', false, 40),
            fab(250, 212, 'mdi-dots-vertical', false, 40),
            // the dock: the summary row with the pause button, then a page of data to swipe, then its dots
            card(8, 314, 284, 108),
            { kind: 'meter', x: 134, y: 320, width: 32, height: 4, value: 1 },
            text(22, 330, 70, () => formatDistance(8400), { bold: true, size: 18 }),
            text(100, 330, 70, () => `+${convertElevation(320)}`, { bold: true, size: 18 }),
            text(176, 336, 60, '14:32', { bold: true, size: 13 }),
            fab(244, 326, 'mdi-pause', true, 40),
            divider(8, 372, 284),
            text(22, 378, 120, 'navigation_page_profile', { key: true, muted: true, size: 11 }),
            text(150, 378, 130, () => formatDistance(15000), { bold: true, size: 11 }),
            { kind: 'bars', x: 22, y: 392, width: 258, height: 20, values: [30, 40, 55, 70, 80, 60, 40, 35, 50, 65] },
            { kind: 'meter', x: 122, y: 414, width: 18, height: 4, value: 1 },
            { kind: 'meter', x: 146, y: 414, width: 6, height: 4, value: 0 },
            { kind: 'meter', x: 158, y: 414, width: 6, height: 4, value: 0 }
        ],
        zones: [
            zone('nav_summary', 'tap', 8, 322, 222, 48),
            zone('nav_pages', 'swipe', 8, 374, 284, 48),
            zone('nav_lens', 'tap', 20, 390, 262, 22),
            zone('end_navigation', 'longPress', 238, 322, 52, 48)
        ]
    },
    {
        id: 'lists',
        parts: [
            pill(10, 12, 136, 34, { labelKey: 'routes', selected: true }),
            pill(154, 12, 136, 34, { labelKey: 'markers' }),
            ...[12000, 8000, 21000].flatMap((meters, index): TutorialPart[] => [
                card(10, 58 + index * 56, 280, 48),
                icon(22, 71 + index * 56, 'mdi-routes', 22),
                text(56, 64 + index * 56, 220, () => formatDistance(meters), { bold: true }),
                text(56, 84 + index * 56, 220, () => formatDuration(meters / 1.2), { muted: true })
            ]),
            text(10, 236, 200, 'settings', { key: true, bold: true }),
            card(10, 264, 280, 48),
            text(22, 270, 250, 'items_data_path', { key: true }),
            text(22, 290, 250, '/AlpiMaps', { muted: true }),
            card(10, 340, 280, 44),
            icon(22, 352, 'mdi-server', 22),
            text(56, 352, 220, 'start_tile_server', { key: true })
        ],
        zones: [
            zone('tabs', 'swipe', 6, 6, 288, 46),
            zone('select', 'longPress', 6, 56, 288, 52),
            zone('data_folder', 'longPress', 6, 260, 288, 56),
            zone('tile_server', 'longPress', 6, 336, 288, 52, () => __ANDROID__)
        ]
    }
];
