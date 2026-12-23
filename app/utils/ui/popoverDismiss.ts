import { closePopover } from '@nativescript-community/ui-popover/svelte';
import { Application, Page } from '@nativescript/core';

type Emitter = { on(eventName: string, handler: () => void): unknown };

/** A popover floats over the window, not over its page: it stays up when the page is hidden. An app that goes to the background, or a page that is left (a page pushed over it, or popped), takes it down. */
export function installPopoverDismiss(app: Emitter = Application, page: Emitter = Page, close: () => unknown = closePopover) {
    app.on(Application.backgroundEvent, () => close());
    page.on('navigatingFrom', () => close());
}
