import { Utils } from '@nativescript/core';
import { lc } from '~/helpers/locale';
import { parseShare, shareOutcome } from '~/features/trains/tickets/passShare';

// Kept light on purpose: the activity loads it before anything else, to read the passes of a share while the permission on its files is valid.
type Listener = (passJsons: string[]) => void;

let pending: string[] | undefined;
let listener: Listener | undefined;

/**
 * Reads the passes an intent carries (a share, an "open with"), once. Does nothing for any other intent.
 * Returns true for a stray file (some bytes shared to the app, no pass in them): the caller lets the activity go, nothing was imported and
 * nothing is shown.
 */
export function consumePassIntent(intent: android.content.Intent): boolean {
    if (!__ANDROID__ || !intent) {
        return false;
    }
    let share: ReturnType<typeof parseShare>;
    try {
        share = parseShare(akylas.alpi.maps.transit.TicketImport.consume(Utils.android.getApplicationContext(), intent));
    } catch (error) {
        DEV_LOG && console.error('consumePassIntent', error);
        return false;
    }
    if (!share) {
        return false;
    }
    const outcome = shareOutcome(share);
    DEV_LOG && console.log('consumePassIntent', share.passes.length, 'pass(es)', outcome);
    if (outcome === 'stray') {
        android.widget.Toast.makeText(Utils.android.getApplicationContext(), lc('ticket_import_empty'), android.widget.Toast.LENGTH_SHORT).show();
        return true;
    }
    if (listener) {
        listener(share.passes);
    } else {
        // an empty list is kept too: a file that says it is a pass with nothing readable in it still has to be told to the user
        pending = [...(pending ?? []), ...share.passes];
    }
    return false;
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
