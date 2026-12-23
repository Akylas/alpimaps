import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@nativescript/core', () => ({ Application: { backgroundEvent: 'background' }, Page: {} }));
vi.mock('@nativescript-community/ui-popover/svelte', () => ({ closePopover: vi.fn(), isPopoverOpened: vi.fn() }));

import { closeAllPopovers, installPopoverDismiss } from './popoverDismiss';

describe('closeAllPopovers', () => {
    it('closes every popover of the stack, the top one first', async () => {
        let open = 2;
        const close = vi.fn(async () => {
            open--;
        });
        await closeAllPopovers(close, () => open > 0);
        expect(close).toHaveBeenCalledTimes(2);
    });

    it('does nothing without a popover', async () => {
        const close = vi.fn();
        await closeAllPopovers(close, () => false);
        expect(close).not.toHaveBeenCalled();
    });

    it('gives up on a popover that stays', async () => {
        const close = vi.fn(async () => undefined);
        await closeAllPopovers(close, () => true, 3);
        expect(close).toHaveBeenCalledTimes(3);
    });
});

describe('installPopoverDismiss', () => {
    const handlers: Record<string, () => void> = {};
    const emitter = (name: string) => ({ on: (event: string, handler: () => void) => (handlers[`${name}:${event}`] = handler) });
    const close = vi.fn();

    beforeEach(() => {
        close.mockClear();
        installPopoverDismiss(emitter('app'), emitter('page'), close);
    });

    it('closes the popovers when the app goes to the background', () => {
        handlers['app:background']();
        expect(close).toHaveBeenCalledTimes(1);
    });

    it('closes the popovers when a page is left, pushed over or popped', () => {
        handlers['page:navigatingFrom']();
        expect(close).toHaveBeenCalledTimes(1);
    });
});
