/**
 * Rows and columns of `count` quick switch tiles: up to `maxPerRow` (four, three for the small tiles) share one row, more wrap into balanced rows
 * (5 = 3+2, 7 = 4+3), every tile keeping one width and the last row left aligned.
 */
export function toggleLayout(count: number, maxPerRow = 4) {
    if (count <= 0) {
        return { rows: 0, columns: 0 };
    }
    const rows = Math.ceil(count / maxPerRow);
    return { rows, columns: Math.ceil(count / rows) };
}
