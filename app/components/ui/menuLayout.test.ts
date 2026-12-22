import { describe, expect, it } from 'vitest';
import { type MenuAction, layoutActionMenu, menuMetrics, menuWidth } from './menuLayout';

const action = (id: string, extra: Partial<MenuAction> = {}): MenuAction => ({ id, name: id, ...extra });
const ids = (actions: MenuAction[]) => actions.map((entry) => entry.id);

describe('layoutActionMenu', () => {
    it('takes the first three actions as the big ones and puts the rest in the list', () => {
        const { big, groups } = layoutActionMenu([action('information'), action('save'), action('directions'), action('astronomy'), action('share')], 3);
        expect(ids(big)).toEqual(['information', 'save', 'directions']);
        expect(groups.map(ids)).toEqual([['astronomy', 'share']]);
    });

    it('keeps no big actions for a choice menu', () => {
        const { big, groups } = layoutActionMenu([action('a'), action('b')], 0);
        expect(big).toEqual([]);
        expect(groups.map(ids)).toEqual([['a', 'b']]);
    });

    it('separates the rows where the group changes', () => {
        const { groups } = layoutActionMenu([action('a', { group: 0 }), action('b', { group: 1 }), action('c', { group: 1 }), action('d', { group: 2 })], 0);
        expect(groups.map(ids)).toEqual([['a'], ['b', 'c'], ['d']]);
    });

    it('never makes a destructive action or a sub menu a big one', () => {
        const { big, groups } = layoutActionMenu([action('edit'), action('delete', { danger: true }), action('share', { page: { title: 'share', actions: [] } }), action('hide')], 3);
        expect(ids(big)).toEqual(['edit', 'hide']);
        expect(groups.map(ids)).toEqual([['share'], ['delete']]);
    });

    it('leaves a destructive action alone in the last group, whatever its place', () => {
        const { groups } = layoutActionMenu([action('delete', { danger: true, group: 1 }), action('a', { group: 1 }), action('share', { group: 1 })], 0);
        expect(groups.map(ids)).toEqual([['a', 'share'], ['delete']]);
    });

    it('has no empty group', () => {
        expect(layoutActionMenu([], 3)).toEqual({ big: [], groups: [] });
        expect(layoutActionMenu([action('a'), action('b')], 3).groups).toEqual([]);
    });
});

describe('menuWidth', () => {
    it('is 316 for the menu of an item and 268 for a choice menu', () => {
        expect(menuWidth({ title: 'item', actions: [], bigActions: 3 })).toBe(316);
        expect(menuWidth({ title: 'choice', actions: [] })).toBe(268);
    });
});

describe('menuMetrics', () => {
    it('adds the header, the big actions, the rows and the hairlines between groups', () => {
        const layout = layoutActionMenu([action('a'), action('b'), action('c'), action('d', { group: 0 }), action('e', { group: 1 }), action('f', { group: 1 })], 3);
        // padding 14, header 52, hairline 9 and tiles 76, then three rows and one hairline
        expect(menuMetrics(layout, 1000)).toEqual({ height: 14 + 52 + 9 + 76 + 3 * 44 + 9, listHeight: 3 * 44 + 9, scrolls: false });
    });

    it('has no tiles or hairline under the header of a choice menu', () => {
        const layout = layoutActionMenu([action('a'), action('b')], 0);
        expect(menuMetrics(layout, 1000)).toEqual({ height: 14 + 52 + 2 * 44, listHeight: 2 * 44, scrolls: false });
    });

    it('takes the header back for a menu that has none', () => {
        const layout = layoutActionMenu([action('a'), action('b')], 0);
        expect(menuMetrics(layout, 1000, false)).toEqual({ height: 14 + 2 * 44, listHeight: 2 * 44, scrolls: false });
    });

    it('scrolls the list only when the menu is taller than the room', () => {
        const layout = layoutActionMenu(
            Array.from({ length: 20 }, (_, index) => action(`row${index}`)),
            0
        );
        expect(menuMetrics(layout, 400)).toEqual({ height: 400, listHeight: 400 - 14 - 52, scrolls: true });
    });
});
