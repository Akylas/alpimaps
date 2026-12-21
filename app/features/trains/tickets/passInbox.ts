import { Utils } from '@nativescript/core';

// Kept light on purpose: the activity loads it before anything else, to read the passes of a share while the permission on its files is valid.
type Listener = (passJsons: string[]) => void;

let pending: string[] | undefined;
let listener: Listener | undefined;

/** Reads the passes an intent carries (a share, an "open with"), once. Does nothing for any other intent. */
export function consumePassIntent(intent: android.content.Intent) {
    if (!__ANDROID__ || !intent) {
        return;
    }
    let json: string;
    try {
        json = akylas.alpi.maps.transit.TicketImport.consume(Utils.android.getApplicationContext(), intent);
    } catch (error) {
        DEV_LOG && console.error('consumePassIntent', error);
        return;
    }
    if (json === null || json === undefined) {
        return;
    }
    const passes: string[] = JSON.parse(json);
    DEV_LOG && console.log('consumePassIntent', passes.length, 'pass(es)');
    if (listener) {
        listener(passes);
    } else {
        // an empty list is kept too: a share with nothing readable in it still has to be told to the user
        pending = [...(pending ?? []), ...passes];
    }
}

/** Who handles the passes once the app can show something: the ones that came first are handed over at once. */
export function onPassesShared(next: Listener | undefined) {
    listener = next;
    if (next && pending) {
        const passes = pending;
        pending = undefined;
        next(passes);
    }
}
