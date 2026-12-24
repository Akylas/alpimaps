import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@nativescript/core', () => ({ Application: { backgroundEvent: 'background' }, Page: {} }));
vi.mock('@nativescript-community/ui-popover/svelte', () => ({ closePopover: vi.fn() }));

import { installPopoverDismiss } from './popoverDismiss';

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
