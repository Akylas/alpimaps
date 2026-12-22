import { type RowPosition, classes, rowPosition } from './classes';

/**
 * The rows of a settings sheet with their place in the section they are in (a section runs up to the next `sectionheader`),
 * for the card of the section: `{ ...row, position }`. The headers are left as they are.
 */
export function withPositions<T extends { type?: string }>(items: T[]): (T & { position?: RowPosition })[] {
    const result: (T & { position?: RowPosition })[] = [];
    let section: T[] = [];
    function flush() {
        section.forEach((item, index) => result.push({ ...item, position: rowPosition(index, section.length) }));
        section = [];
    }
    for (const item of items) {
        if (item.type === 'sectionheader') {
            flush();
            result.push(item);
        } else {
            section.push(item);
        }
    }
    flush();
    return result;
}

/** The class of a row that is part of a section card. */
export function sheetRowClass(position?: RowPosition): string | null {
    return position ? classes('ui-sheet-row', position) : null;
}
