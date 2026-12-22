import type { ButtonKind } from './classes';

/**
 * The colour of the words of an iOS 26 glass button. A formatted string draws its spans in the system's own foreground unless they
 * carry a colour, and that one turns dark when the button is disabled or something is presented over it: the spans must say it.
 */
export function buttonInk(kind: ButtonKind, palette: { colorPrimary: string; colorOnPrimary: string; colorOnErrorContainer: string }): string {
    switch (kind) {
        case 'filled':
            return palette.colorOnPrimary;
        case 'danger':
            return palette.colorOnErrorContainer;
        default:
            return palette.colorPrimary;
    }
}
