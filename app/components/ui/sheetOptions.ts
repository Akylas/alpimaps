import { isGlass } from '~/helpers/theme';

/**
 * Options for `showBottomSheet` of a settings sheet. iOS 26: the system sheet is glass when the app does not paint a
 * background behind it (`transparent`), the content then paints only the section cards.
 */
export const settingsSheetOptions = { transparent: isGlass };
