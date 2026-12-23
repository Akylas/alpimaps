import { closePopover, isPopoverOpened } from '@nativescript-community/ui-popover/svelte';
import { Application, Page } from '@nativescript/core';

type Emitter = { on(eventName: string, handler: () => void): unknown };

/** The popovers float over the window, not over their page: they stay up when the page is hidden. */
export async function closeAllPopovers(close: () => Promise<unknown> = closePopover, isOpened = isPopoverOpened, maxDepth = 5) {
    for (let depth = 0; depth < maxDepth && isOpened(); depth++) {
        await close();
    }
}

/** A page that is left (a page pushed over it, or popped) or an app that goes to the background takes its popovers down. */
export function installPopoverDismiss(app: Emitter = Application, page: Emitter = Page, close: () => unknown = closeAllPopovers) {
    app.on(Application.backgroundEvent, () => close());
    page.on('navigatingFrom', () => close());
}
