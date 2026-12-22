// The size and the lines of the item sheet's title. The native auto size cannot do it: it fits one line, or the height it is
// given, and the second line of a long name was cut off. A title takes one line, shrunk if need be, then two, before the ellipsis.
export type MeasureText = (text: string, fontSize: number) => number;

export const TITLE_MAX_LINES = 2;

/** The lines a text takes once wrapped at its words (a word wider than a line is broken). */
export function countLines(text: string, width: number, fontSize: number, measure: MeasureText) {
    const spaceWidth = measure(' ', fontSize);
    let lines = 1;
    let used = 0;
    for (const word of text.split(' ').filter(Boolean)) {
        const wordWidth = measure(word, fontSize);
        if (wordWidth > width) {
            const wordLines = Math.ceil(wordWidth / width);
            lines += used > 0 ? wordLines : wordLines - 1;
            used = wordWidth - (wordLines - 1) * width;
        } else if (used === 0) {
            used = wordWidth;
        } else if (used + spaceWidth + wordWidth <= width) {
            used += spaceWidth + wordWidth;
        } else {
            lines++;
            used = wordWidth;
        }
    }
    return lines;
}

/** The biggest size that keeps the title on one line, else the biggest that holds it in two: the smallest one is left to the ellipsis. */
export function fitTitle(text: string, width: number, measure: MeasureText, { maxSize, minSize }: { maxSize: number; minSize: number }) {
    for (let fontSize = maxSize; fontSize >= minSize; fontSize--) {
        if (countLines(text, width, fontSize, measure) === 1) {
            return { fontSize, lines: 1 };
        }
    }
    for (let fontSize = maxSize; fontSize >= minSize; fontSize--) {
        if (countLines(text, width, fontSize, measure) <= TITLE_MAX_LINES) {
            return { fontSize, lines: TITLE_MAX_LINES };
        }
    }
    return { fontSize: minSize, lines: TITLE_MAX_LINES };
}
