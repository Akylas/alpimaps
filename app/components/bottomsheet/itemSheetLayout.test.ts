import { describe, expect, it, vi } from 'vitest';

vi.stubGlobal('__ANDROID__', false);
vi.mock('~/helpers/locale', () => ({ lc: (key: string) => key }));

const { ACTIONS_HEIGHT, actionLabel, headerHeight, layoutActions, sheetSteps, stepIndexOfCard, titleRowHeight } = await import('./itemSheetLayout');

// a letter is 10 wide
const measure = (text: string) => text.length * 10;
const action = (id: string, extra: { label?: string; tooltip?: string } = {}) => ({ id, ...extra });

describe('actionLabel', () => {
    it('prefers the action own label, then the word of a labelled button, then the tooltip', () => {
        expect(actionLabel(action('save', { label: 'Add', tooltip: 'tip' }))).toBe('Add');
        expect(actionLabel(action('navigate', { tooltip: 'tip' }))).toBe('start');
        expect(actionLabel(action('hide', { tooltip: 'tip' }))).toBe('tip');
    });
});

describe('layoutActions', () => {
    // a label of 4 letters is 40 wide: a labelled button takes 32 + 22 + 40 + 8 gap = 102, a round slot 44
    const actions = [action('navigate'), action('plan'), action('share', { label: 'abcd' }), action('hide', { label: 'abcd' }), action('web', { label: 'abcd' })].map((entry) => ({
        ...entry,
        label: entry.label ?? 'abcd'
    }));
    it('keeps the main and the plan button labelled, the others round, when the width takes all', () => {
        const { labelled, overflow, round } = layoutActions(actions, 'navigate', 500, 1, measure);
        expect(labelled.map(({ id }) => id)).toEqual(['navigate', 'plan']);
        expect(round.map(({ id }) => id)).toEqual(['share', 'hide', 'web']);
        expect(overflow).toEqual([]);
    });
    it('sends what does not fit under the "…", which has a slot of its own', () => {
        // room 200: both labelled buttons (204) do not fit, the tonal one goes round, and the slots left after the main one are 1 with the "…"
        const { labelled, overflow, round } = layoutActions(actions, 'navigate', 232, 1, measure);
        expect(labelled.map(({ id }) => id)).toEqual(['navigate']);
        expect(round.map(({ id }) => id)).toEqual(['plan']);
        expect(overflow.map(({ id }) => id)).toEqual(['share', 'hide', 'web']);
    });
    it('drops the tonal label sooner at a larger text scale', () => {
        expect(layoutActions(actions, 'navigate', 282, 1, measure).labelled.map(({ id }) => id)).toEqual(['navigate', 'plan']);
        expect(layoutActions(actions, 'navigate', 282, 1.3, measure).labelled.map(({ id }) => id)).toEqual(['navigate']);
    });
    it('falls back on the address, then the information, for the tonal button', () => {
        const place = [action('edit', { label: 'abcd' }), action('information', { label: 'abcd' }), action('address', { label: 'abcd' })];
        expect(layoutActions(place, 'edit', 500, 1, measure).labelled.map(({ id }) => id)).toEqual(['edit', 'address']);
    });
});

describe('header heights', () => {
    const route = { route: {} } as any;
    const place = {} as any;
    it('gives a route the stat tiles under its title', () => {
        expect(headerHeight(route, 0)).toBe(128);
        expect(headerHeight(place, 0)).toBe(76);
    });
    it('grows with the lines of a long title', () => {
        expect(titleRowHeight(place, 110)).toBe(110);
        expect(headerHeight(route, 110)).toBe(162);
    });
});

describe('sheetSteps', () => {
    const card = (id: string, height: number) => ({ id, height, card: undefined }) as any;
    it('is the header, the actions, then each card that has a height, over the inset', () => {
        expect(sheetSteps([card('profile', 240), card('hidden', 0), card('stats', 100)], 128, 20)).toEqual([0, 148, 148 + ACTIONS_HEIGHT, 148 + ACTIONS_HEIGHT + 240, 148 + ACTIONS_HEIGHT + 340]);
    });
    it('keeps 0 as the closed step with nothing else to show', () => {
        expect(sheetSteps([], 76, 0)).toEqual([0, 76, 76 + ACTIONS_HEIGHT]);
    });
});

describe('stepIndexOfCard', () => {
    const card = (id: string, height: number) => ({ id, height, card: undefined }) as any;
    const cards = [card('profile', 240), card('hidden', 0), card('stats', 100)];
    it('counts the closed step, the header and the actions before the cards', () => {
        expect(stepIndexOfCard(cards, 'profile')).toBe(3);
        expect(stepIndexOfCard(cards, 'stats')).toBe(4);
    });
    it('is -1 for a card with no height or that is not there', () => {
        expect(stepIndexOfCard(cards, 'hidden')).toBe(-1);
        expect(stepIndexOfCard(cards, 'weather')).toBe(-1);
    });
});
