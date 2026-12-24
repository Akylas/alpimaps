// What the popover menu of the design is made of (COMPONENTS.md, "Popover menus"): a header, up to three big actions, then one list
// in groups. Layout and sizes live here so they can be tested, and so the popover knows its size before it is drawn.

export interface MenuAction {
    id: string;
    name: string;
    /** a Phosphor glyph (`ph-…`), or another font's with `iconFontFamily` */
    icon?: string;
    iconFontFamily?: string;
    /** rows of the same group stay together, a hairline separates two groups */
    group?: number;
    /** a big tile drawn filled, for the one action to learn first */
    prominent?: boolean;
    /** shown in the danger colour, alone in the last group */
    danger?: boolean;
    /** the current choice of a choice menu: it gets a tick */
    checked?: boolean;
    /** a sub menu: replaces the popover at the same anchor, with a back arrow in its header */
    page?: MenuPage<any>;
}

export interface MenuPage<T extends MenuAction = MenuAction> {
    /** none: the menu has no header (the actions of a control say enough) */
    title?: string;
    /** one line of context: what the actions are for */
    subtitle?: string;
    /** the glyph of the little tile of the header */
    icon?: string;
    iconFontFamily?: string;
    actions: T[];
    /** how many of the first actions are big tiles: 3 for the menu of an item, none (the default) for a choice menu */
    bigActions?: number;
}

export const MENU_WIDTH_ITEM = 316;
export const MENU_WIDTH_CHOICE = 268;
export const MENU_HEADER_HEIGHT = 52;
export const MENU_ROW_HEIGHT = 44;
/** the tiles: 68 high, with the room around them */
export const MENU_BIG_HEIGHT = 76;
/** a hairline and the air around it */
export const MENU_HAIRLINE_HEIGHT = 9;
const MENU_PADDING = 14;

/** The width of a menu is the one of its first page: a sub menu opens in the same popover. */
export function menuWidth(page: MenuPage): number {
    return page.bigActions ? MENU_WIDTH_ITEM : MENU_WIDTH_CHOICE;
}

/**
 * The first `bigCount` actions that can be a tile come out as `big` (not a destructive one, nor one that goes deeper); the others are
 * the list, split into groups where `group` changes, with a destructive action alone in the last one.
 */
export function layoutActionMenu<T extends MenuAction>(actions: T[], bigCount: number): { big: T[]; groups: T[][] } {
    const big: T[] = [];
    const rows: T[] = [];
    const destructive: T[] = [];
    for (const action of actions) {
        if (action.danger) {
            destructive.push(action);
        } else if (big.length < bigCount && !action.page) {
            big.push(action);
        } else {
            rows.push(action);
        }
    }
    const groups: T[][] = [];
    rows.forEach((action, index) => {
        if (index > 0 && action.group === rows[index - 1].group) {
            groups[groups.length - 1].push(action);
        } else {
            groups.push([action]);
        }
    });
    if (destructive.length) {
        groups.push(destructive);
    }
    return { big, groups };
}

/** The height of the menu and of its list: the list is the only part that scrolls, when the menu would not fit in `maxHeight`. */
export function menuMetrics(layout: { big: unknown[]; groups: unknown[][] }, maxHeight: number, withHeader = true) {
    const rowCount = layout.groups.reduce((sum, group) => sum + group.length, 0);
    const fixed = MENU_PADDING + (withHeader ? MENU_HEADER_HEIGHT : 0) + (layout.big.length ? MENU_HAIRLINE_HEIGHT + MENU_BIG_HEIGHT : 0);
    const contentHeight = rowCount * MENU_ROW_HEIGHT + Math.max(0, layout.groups.length - 1) * MENU_HAIRLINE_HEIGHT;
    const scrolls = fixed + contentHeight > maxHeight;
    const listHeight = scrolls ? maxHeight - fixed : contentHeight;
    return { height: fixed + listHeight, listHeight, scrolls };
}

/** What an `ActionMenu` reports when the back arrow of a sub menu is tapped. */
export const MENU_BACK: MenuAction = { id: '__back', name: '' };
