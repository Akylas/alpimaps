/** The route page's rows, flat for its one collectionview. Pure: nothing here may import NativeScript. */
import type { LensFact, RouteCtx, RoutePageRow, RoutePageSection } from '~/routeFeatures/registry';
import { tripTimes } from '~/routeFeatures/page/trip';

export type PageRow =
    | { type: 'tiles'; key: 'tiles' }
    /** the times of the ride and what the features say of it: follows the analysis like the tiles */
    | { type: 'trip'; key: 'trip' }
    | { type: 'profile'; key: 'profile' }
    | { type: 'section'; key: string; section: RoutePageSection; open: boolean; summary?: string; facts?: LensFact[]; icon?: string }
    | { type: 'body'; key: string; section: string; row: RoutePageRow; /** The card's last row, which rounds its bottom. */ last: boolean }
    | { type: 'footer'; key: 'footer' };

/** Section id to open, as the user left it on this visit; a section missing here is closed. */
export type StoredSections = Record<string, boolean>;

/** What the user chose; closed until then, so the page opens on its tiles and profile. */
export function isSectionOpen(section: Pick<RoutePageSection, 'id'>, stored: StoredSections): boolean {
    return stored[section.id] ?? false;
}

/** A section's body as list rows, its last one rounding the card. */
export function bodyRows(sectionId: string, body: RoutePageRow[]): PageRow[] {
    return body.map((row, index) => ({ type: 'body', key: `${sectionId}:${row.key}`, section: sectionId, row, last: index === body.length - 1 }));
}

export function pageRows({ ctx, hasProfile, sections, stored }: { sections: RoutePageSection[]; ctx: RouteCtx; stored: StoredSections; hasProfile: boolean }): PageRow[] {
    const rows: PageRow[] = [{ type: 'tiles', key: 'tiles' }];
    // a route with no line has no ride to time
    if (tripTimes(ctx.item, Date.now())) {
        rows.push({ type: 'trip', key: 'trip' });
    }
    if (hasProfile) {
        rows.push({ type: 'profile', key: 'profile' });
    }
    sections.forEach((section) => {
        const body = section.rows(ctx);
        if (!body.length) {
            return;
        }
        const open = isSectionOpen(section, stored);
        rows.push({ type: 'section', key: 'section:' + section.id, section, open, summary: section.summary?.(ctx), facts: section.facts?.(ctx), icon: section.iconOf?.(ctx) });
        if (open) {
            rows.push(...bodyRows(section.id, body));
        }
    });
    rows.push({ type: 'footer', key: 'footer' });
    return rows;
}

/** Whether a row shows what it showed: the header by what it says, the body by its data and by rounding the card, the others as their type says. */
export function sameRow(shown: PageRow, next: PageRow): boolean {
    if (shown.type === 'section' && next.type === 'section') {
        return shown.open === next.open && shown.summary === next.summary && shown.icon === next.icon && JSON.stringify(shown.facts) === JSON.stringify(next.facts);
    }
    if (shown.type === 'body' && next.type === 'body') {
        return shown.last === next.last && JSON.stringify(shown.row.data) === JSON.stringify(next.row.data);
    }
    return shown.type === next.type;
}

/** The rows, with the object a row had where it did not change: a keyed list tells a row's component only when its object is another. */
export function keepRows(shown: PageRow[], next: PageRow[]): PageRow[] {
    const before = new Map(shown.map((row) => [row.key, row]));
    return next.map((row) => {
        const kept = before.get(row.key);
        return kept && sameRow(kept, row) ? kept : row;
    });
}
