export type ButtonKind = 'filled' | 'tonal' | 'outline' | 'text' | 'danger';
export type RowPosition = 'first' | 'middle' | 'last' | 'only';

/** Joins the class names that are set: `classes('ui-btn', selected && 'selected')`. */
export function classes(...parts: unknown[]): string {
    return parts.filter((part) => typeof part === 'string' && part.length).join(' ');
}

/** Where a row sits in its group: Android rounds the ends of a group and squares the rows between. */
export function rowPosition(index: number, count: number): RowPosition {
    if (count <= 1) {
        return 'only';
    }
    return index === 0 ? 'first' : index === count - 1 ? 'last' : 'middle';
}

/** The check before the label of a selected control: on Android, where on is never the fill alone (UX rule 4); the others have their own cue. */
export function selectedCheck(selected: boolean): string {
    return selected && __ANDROID__ ? 'ph-check ' : '';
}
