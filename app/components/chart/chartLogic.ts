import type { Entry } from '@nativescript-community/ui-chart/data/Entry';
import { Color } from '@nativescript/core';
import { convertDurationSeconds, convertElevation, formatDistance } from '~/helpers/formatter';
import type { RouteProfile } from '~/models/Item';
import type { ProfileFillStop, ProfileMark } from '~/routeFeatures/registry';
import { gradeBucketIndex, gradeColor, gradeShades } from '~/utils/grade';

/** what ui-chart fills a line set with by default, out of 255 */
export const DEFAULT_FILL_ALPHA = 85;
/** the line carries the colour of a section at full strength, its fill is the wash under it */
const GRADE_FILL_ALPHA = 95;
/** a lens that has its own colours (a surface, a road) is read from its fill as much as from the line */
const LENS_FILL_ALPHA = 150;
/** a lens that lays its own drawing over the profile leaves the grades this much of their fill */
const FADED_FILL_SHARE = 0.38;

// the marks lie in the room the axis labels leave under the plot
const MARK_GAP = 0;
export const MARK_HEIGHT = 3;
// the second row is lifted 2 px: it overlaps the foot of the first by half a pixel
const MARK_LANE_GAP = -0.5;
/** of the plot's height, the bottom part of it, and what is under it, a tap counts as on the marks */
const MARK_HIT_HEIGHT = 0.1;

type ProfilePoint = RouteProfile['data'][number];

/** The profile indexes of a stretch, clamped to the data: `to` is never before `from`. */
export function clampStretch(range: { fromIndex: number; toIndex: number }, length: number) {
    const from = Math.max(Math.min(range.fromIndex, length - 1), 0);
    const to = Math.max(Math.min(range.toIndex, length - 1), from);
    return { from, to };
}

/** The lowest and highest elevation from index `from` to `to`, both ends in. `min > max` when no index is in the data. */
export function elevationExtent(data: ProfilePoint[], from: number, to: number) {
    let min = Infinity;
    let max = -Infinity;
    for (let index = Math.max(from, 0); index <= Math.min(to, data.length - 1); index++) {
        min = Math.min(min, data[index].a);
        max = Math.max(max, data[index].a);
    }
    return { min, max };
}

/** Each kind of mark has a row of its own, in the order the features gave them: two kinds over the same stretch both show. */
export function markLanes(marks: ProfileMark[]) {
    const kinds: string[] = [];
    for (const { kind } of marks) {
        if (!kinds.includes(kind)) {
            kinds.push(kind);
        }
    }
    return kinds;
}
export const laneTop = (lane: number) => MARK_GAP + lane * (MARK_HEIGHT + MARK_LANE_GAP);

/**
 * The attention mark a tap on the bottom edge of the plot, or under it, is on, -1 for none. `x` is the distance tapped, `touchY` its
 * pixel.
 */
export function markIndexAt(marks: ProfileMark[], x: number, touchY: number | undefined, contentTop: number, contentBottom: number) {
    if (!marks.length || touchY === undefined) {
        return -1;
    }
    if (touchY < contentBottom - (contentBottom - contentTop) * MARK_HIT_HEIGHT) {
        return -1;
    }
    // over the same stretch, the row the finger is nearest to
    const lanes = markLanes(marks);
    const fromPlot = touchY - contentBottom;
    let found = -1;
    let foundDistance = Infinity;
    marks.forEach(({ from, kind, to }, index) => {
        if (x >= from && x <= to) {
            const distance = Math.abs(fromPlot - (laneTop(lanes.indexOf(kind)) + MARK_HEIGHT / 2));
            if (distance < foundDistance) {
                found = index;
                foundDistance = distance;
            }
        }
    });
    return found;
}

/**
 * What the fill is coloured with: the lens' stops, else the grade's if shown, and the shade each is on e-ink, from the grade of its
 * stretch, a lens with its own shades keeping them. One stop is a route all of one kind: the colouring takes two to run between, so
 * it is given its end.
 */
export function fillColouring(chosen: ProfileFillStop[] | null | undefined, profileData: ProfilePoint[]) {
    const stops = chosen?.length === 1 ? [chosen[0], { ...chosen[0], d: profileData.length - 1 }] : chosen;
    const shades = (stops ?? []).map((stop, index) => {
        // a lens can run longer than the profile: the match of an imported track has more points than the track
        const end = Math.min(stops[index + 1]?.d ?? profileData.length - 1, profileData.length - 1);
        let grades = 0;
        for (let point = stop.d; point <= end; point++) {
            grades += profileData[point].g ?? 0;
        }
        // a lens that has its own colours has its own shades: the grade's is for what it did not say
        const shade = stop.shade ?? gradeShades[gradeBucketIndex(grades / Math.max(1, end - stop.d + 1))] ?? 0;
        return shade > 0 ? new Color('#000000').setAlpha(shade).hex : '';
    });
    return { stops, shades };
}

/**
 * The fill's alpha when it is coloured by stops. The grade buckets only mean something if they can be told apart, and the chart's
 * default would wash them out. Eink keeps that default: there the fill is a grey wedge behind the curve, and darkening it buries the
 * line in it.
 */
export function colouredFillAlpha(greys: boolean, hasLensFill: boolean, fade: boolean, boost = 1) {
    return greys ? DEFAULT_FILL_ALPHA : boostFillAlpha(Math.round((hasLensFill ? LENS_FILL_ALPHA : GRADE_FILL_ALPHA) * (fade ? FADED_FILL_SHARE : 1)), boost);
}

/** A color screen that washes out (e-ink color) loses a faint wash entirely: the color boost of the map deepens the fill too. */
export function boostFillAlpha(alpha: number, boost: number) {
    return Math.min(255, Math.round(alpha * Math.max(1, boost)));
}

/** What the bubble of the cursor says, a line each: the point, then what the lens in use says of it. */
export function bubbleLines(entry: { d: number; a: number; g?: number }, lensNote?: string) {
    return [[formatDistance(entry.d), convertElevation(entry.a || 0), (entry.g || 0).toFixed(0) + ' %'].join(' · '), ...(lensNote ? [lensNote] : [])];
}

/** The icon-led readout of the point under the cursor, the way to the end of the route first. */
export function highlightSpans(
    itemData: ProfilePoint | Entry,
    params: { remainingDistance: number; remainingTime: number; dplus?: number; dmin?: number },
    { iconFont, iconColor }: { iconFont: string; iconColor: string }
) {
    const spans: { fontFamily?: string; color?: string; text: string }[] = [
        {
            fontFamily: iconFont,
            color: iconColor,
            text: 'mdi-arrow-expand-right'
        },
        {
            text: formatDistance(params.remainingDistance) + '  '
        },
        {
            fontFamily: iconFont,
            color: iconColor,
            text: 'mdi-triangle-outline'
        },
        {
            text: (itemData.a || 0).toFixed() + 'm' + '  '
        },
        {
            fontFamily: iconFont,
            color: iconColor,
            text: 'mdi-angle-acute'
        },
        {
            // one decimal, and the section colour, so this agrees with the fill under it
            color: gradeColor(itemData.g || 0),
            text: (itemData.g || 0).toFixed(1) + '% '
        }
    ];
    if (!isNaN(itemData.dp) && params.dplus - itemData.dp > 0) {
        spans.push(
            {
                fontFamily: iconFont,
                color: iconColor,
                text: 'mdi-arrow-top-right'
            },
            {
                text: convertElevation(params.dplus - itemData.dp) + ' '
            }
        );
    }
    if (!isNaN(itemData.dm) && Math.abs(params.dmin - itemData.dm) > 0) {
        spans.push(
            {
                fontFamily: iconFont,
                color: iconColor,
                text: 'mdi-arrow-bottom-right'
            },
            {
                text: convertElevation(-(params.dmin - itemData.dm)) + ' '
            }
        );
    }
    if (!isNaN(params.remainingTime)) {
        spans.unshift(
            {
                fontFamily: iconFont,
                color: iconColor,
                text: 'mdi-timer-outline'
            },
            {
                text: convertDurationSeconds(params.remainingTime) + '  '
            }
        );
    }
    return spans;
}
