import { lc } from '~/helpers/locale';
import type { Item } from '~/models/Item';
import type { RouteSheetCardLayout } from '~/routeFeatures/registry';

// the title block: the grabber, the title and its line (the sheet's top is the grabber's 8 over a 22 padding)
const INFOVIEW_HEIGHT = 76;
// the route header's stat tiles, under its title block: 4 of air over and under the 44 high tiles
const ROUTE_TILES_HEIGHT = 52;
const ROUTE_TITLE_HEIGHT = 76;
// the actions row: a filled main button and a tonal one with their label, then round icon buttons
const ACTION_BUTTON_HEIGHT = 40;
const ACTION_BUTTON_GAP = 8;
const ACTION_ROW_PADDING = 16;
const ACTION_LABEL_PADDING = 16;
// the glyph of a labelled button and the space after it
const ACTION_ICON_WIDTH = 22;
const ACTION_ROUND_GAP = 4;
// the round buttons of Android are wider than high, as drawn (keep in step with `.info-action`)
const ACTION_ROUND_WIDTH = __ANDROID__ ? 48 : 40;
// the buttons' 6 over and under
export const ACTIONS_HEIGHT = ACTION_BUTTON_HEIGHT + 12;
export const OVERFLOW_ID = '__overflow';
// the words of the labelled buttons; the others fall back on their own label, then their tooltip
const ACTION_LABELS: Record<string, () => string> = {
    information: () => lc('information'),
    plan: () => lc('plan'),
    navigate: () => lc('start'),
    edit: () => lc('edit'),
    add_waypoint: () => lc('add_waypoint'),
    remove_waypoint: () => lc('remove_waypoint')
};

interface ActionLike {
    id: string;
    label?: string;
    tooltip?: string;
}

export function actionLabel(action: ActionLike) {
    return action.label ?? ACTION_LABELS[action.id]?.() ?? action.tooltip;
}

/**
 * Which buttons carry their words, which are round, and which go under the "…": the main one and a tonal one first, as many as the
 * width takes. `measureText` measures a label as the buttons draw it: the words are not as wide as a letter count says.
 */
export function layoutActions<T extends ActionLike>(actions: T[], mainId: string, width: number, scale: number, measureText: (text: string) => number) {
    // the button's width: its padding, its icon and the space after it, and the label's text
    const labelledWidth = (action: ActionLike) => ACTION_LABEL_PADDING * 2 + ACTION_ICON_WIDTH + Math.ceil(measureText(actionLabel(action)) * scale);
    const main = actions.find((action) => action.id === mainId);
    // a route's is its page, a place's its address or information
    let tonal = actions.find((action) => action.id === 'plan') ?? actions.find((action) => action.id === 'address') ?? actions.find((action) => action.id === 'information');
    // the last button's gap hangs over the padding
    const room = width - ACTION_ROW_PADDING * 2;
    const slot = ACTION_ROUND_WIDTH + ACTION_ROUND_GAP;
    const labelledTotal = (candidates: T[]) => candidates.reduce((total, action) => total + labelledWidth(action) + ACTION_BUTTON_GAP, 0);
    // too narrow for both words and the "…": the tonal one goes round
    if (tonal && labelledTotal([main, tonal].filter((action) => !!action)) + slot - ACTION_ROUND_GAP > room) {
        tonal = undefined;
    }
    const labelled = [main, tonal].filter((action) => !!action);
    const used = labelledTotal(labelled);
    const rest = actions.filter((action) => !labelled.includes(action));
    if (used + rest.length * slot - ACTION_ROUND_GAP <= room) {
        return { labelled, round: rest, overflow: [] };
    }
    // the last slot is the "…"
    const count = Math.max(0, Math.floor((room - used + ACTION_ROUND_GAP) / slot) - 1);
    return { labelled, round: rest.slice(0, count), overflow: rest.slice(count) };
}

// the title row grows with the lines of a long title, the title block reports what it takes
export function titleRowHeight(it: Item, reported: number) {
    return Math.max(it?.route ? ROUTE_TITLE_HEIGHT : INFOVIEW_HEIGHT, reported);
}
export function headerHeight(it: Item, reported: number) {
    return titleRowHeight(it, reported) + (it?.route ? ROUTE_TILES_HEIGHT : 0);
}

/** The steps of the sheet: closed, the header, the actions, then each card that has a height. `inset` is the room under the last card. */
export function sheetSteps(cards: RouteSheetCardLayout[], header: number, inset: number) {
    // 0 always stays the first step: the sheet treats `steps[0] === 0` as its closed state and
    // gets stuck if it is missing
    const result = [0];
    let total = header;
    result.push(total + inset);
    total += ACTIONS_HEIGHT;
    result.push(total + inset);
    cards.forEach((layout) => {
        if (layout.height > 0) {
            total += layout.height;
            result.push(total + inset);
        }
    });
    return result;
}

/** The step that ends on the card, -1 when it is not shown. Steps start at 0, the header and the actions. */
export function stepIndexOfCard(cards: RouteSheetCardLayout[], id: string) {
    let index = 2;
    for (const layout of cards) {
        if (layout.height > 0) {
            index++;
        }
        if (layout.id === id) {
            return layout.height > 0 ? index : -1;
        }
    }
    return -1;
}
