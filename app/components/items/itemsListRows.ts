export interface Formats {
    distance: (meters: number) => string;
    duration: (seconds: number) => string;
    elevation: (meters: number) => string;
}
export interface StatsSource {
    route?: { totalDistance?: number; totalTime?: number };
    properties?: { [key: string]: unknown; distance?: number; ascent?: number; descent?: number };
    profile?: { max?: unknown; dplus?: number; dmin?: number };
}

/** What a row of a route says under its name: how far, how long and how much it climbs, as far as it is known. */
export function routeStats(item: StatsSource, formats: Formats): string[] {
    const stats: string[] = [];
    const distance = item.route?.totalDistance || (item.properties?.distance ? item.properties.distance * 1000 : 0);
    if (distance) {
        stats.push(formats.distance(distance));
    }
    if (item.route?.totalTime) {
        stats.push(formats.duration(item.route.totalTime));
    }
    // the profile is the measure; without it the file's own figure
    const climb = item.profile?.max ? item.profile.dplus : item.properties?.ascent;
    if (climb > 0) {
        stats.push('+' + formats.elevation(climb));
    }
    return stats;
}

// the accents are the combining marks U+0300 to U+036F that the decomposition leaves; `\p{Diacritic}` is not known to the iOS runtime
function plain(text: string) {
    return text
        .normalize('NFD')
        .split('')
        .filter((character) => character.charCodeAt(0) < 0x300 || character.charCodeAt(0) > 0x36f)
        .join('')
        .toLowerCase();
}

/** Whether the search words are in the name of an item or of its group. */
export function matchesQuery(title: string, group: string | undefined, query: string): boolean {
    const words = plain(query.trim());
    return !words || plain(title ?? '').includes(words) || plain(group ?? '').includes(words);
}

export interface Totals {
    totalDistance?: number;
    totalTime?: number;
    dplus?: number;
    dmin?: number;
}

/** What a group of routes adds up to, in the line under its name. */
export function groupStats(totals: Totals, formats: Formats): string[] {
    const stats: string[] = [];
    if (totals.totalDistance) {
        stats.push(formats.distance(totals.totalDistance));
    }
    if (totals.totalTime) {
        stats.push(formats.duration(totals.totalTime));
    }
    if (totals.dplus > 0) {
        stats.push('+' + formats.elevation(totals.dplus));
    }
    if (totals.dmin < 0) {
        stats.push('-' + formats.elevation(-totals.dmin));
    }
    return stats;
}

/** The glyph (Phosphor) of the activity a route was computed for. */
export function activityIcon(type: string, subtype: string): string {
    if (type === 'bicycle') {
        return subtype === 'mountain' || subtype === 'enduro' ? 'ph-mountains' : 'ph-person-simple-bike';
    }
    return subtype === 'running' ? 'ph-person-simple-run' : subtype === 'trail' ? 'ph-tree-evergreen' : subtype === 'mountainairing' ? 'ph-mountains' : 'ph-person-simple-hike';
}
