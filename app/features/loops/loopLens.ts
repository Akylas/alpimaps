// A loop coloured by what it is made of, as the loop generator of the SDK's examples does: by grade, by surface, or only its climbs. Pure:
// nothing here may import NativeScript.
import type { ProfileFillStop, ProfileMark } from '~/routeFeatures/registry';
import type { RouteProfile, RouteStats } from '~/models/Item';
import type { MapPos } from '~/utils/geo';

export type LoopLens = 'none' | 'grade' | 'surface' | 'climbs';
export const LOOP_LENSES: LoopLens[] = ['none', 'grade', 'surface', 'climbs'];

export interface LensSegment {
    color: string;
    positions: MapPos[];
}

const COLOR_CLIMB = '#e8590c';
const COLOR_UNKNOWN_SURFACE = '#9aa0a6';
/** the profile where the lens has nothing to say */
const COLOR_NO_LENS = '#9aa0a6';

export interface LensRange {
    color: string;
    /** indexes of the points of the loop, both included */
    from: number;
    to: number;
}

/** A piece of the loop of a single point is no piece. */
function range(from: number, to: number, color: string): LensRange[] {
    return to > from ? [{ color, from, to }] : [];
}

/** What the lens colours, as ranges of the points of the loop. `surfaceColors` is the palette of the surfaces. Nothing while the loop is not read from the map yet. */
export function lensRanges(lens: LoopLens, analysis: { profile?: RouteProfile; stats?: RouteStats }, surfaceColors: { [surface: string]: string }): LensRange[] {
    switch (lens) {
        case 'grade':
            return (analysis.profile?.sections ?? []).flatMap((section) => range(section.startIndex, section.endIndex, section.color));
        case 'surface':
            return (analysis.stats?.surfaceSegments ?? []).flatMap((segment) => range(segment.start, segment.end, surfaceColors[segment.id] ?? COLOR_UNKNOWN_SURFACE));
        case 'climbs':
            return (analysis.profile?.ascents ?? []).flatMap((ascent) => range(ascent.startIndex, ascent.endIndex, COLOR_CLIMB));
        default:
            return [];
    }
}

/** The same, as lines of the map: what the lens draws over the loop. */
export function lensSegments(lens: LoopLens, positions: MapPos[], analysis: { profile?: RouteProfile; stats?: RouteStats }, surfaceColors: { [surface: string]: string }): LensSegment[] {
    return lensRanges(lens, analysis, surfaceColors).map(({ color, from, to }) => ({ color, positions: positions.slice(from, to + 1) }));
}

/** What the profile chart is given to show a lens: the pieces as the marks under the plot, and the fill of the plot. */
export interface LensProfileStyle {
    marks: ProfileMark[];
    /** colours by data index, null for the chart's own */
    fill: ProfileFillStop[] | null;
    /** the chart colours the fill by grade itself */
    grades: boolean;
}

/**
 * The marks under the profile are the lens' pieces, the surfaces when no lens is on. Its fill follows them where the lens has colours of its own;
 * the grade lens is the chart's own grade fill. The marks are one kind, `steep` being the first of the two the chart has: a lens is one lane.
 */
export function lensProfileStyle(lens: LoopLens, analysis: { profile?: RouteProfile; stats?: RouteStats }, surfaceColors: { [surface: string]: string }): LensProfileStyle {
    const data = analysis.profile?.data;
    if (!data?.length) {
        return { marks: [], fill: null, grades: false };
    }
    const ranges = lensRanges(lens === 'none' ? 'surface' : lens, analysis, surfaceColors)
        .filter((piece) => piece.from >= 0 && piece.to < data.length)
        .sort((first, second) => first.from - second.from);
    const marks = ranges.map((piece): ProfileMark => ({ from: data[piece.from].d, to: data[piece.to].d, kind: 'steep', color: piece.color }));
    if (lens === 'none' || lens === 'grade') {
        return { marks, fill: null, grades: lens === 'grade' };
    }
    const fill: ProfileFillStop[] = [];
    let reached = 0;
    for (const piece of ranges) {
        if (piece.from > reached) {
            fill.push({ d: reached, color: COLOR_NO_LENS });
        }
        fill.push({ d: piece.from, color: piece.color });
        reached = piece.to;
    }
    if (reached < data.length - 1 || !fill.length) {
        fill.push({ d: reached, color: COLOR_NO_LENS });
    }
    return { marks, fill, grades: false };
}
