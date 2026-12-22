import { AndroidApplication, type AndroidActivityNewIntentEventData, Application } from '@nativescript/core';
import { showError } from '@shared/utils/showError';
import { showTrainPage } from '~/features/trains/followedActions';
import { showTransitSheet } from '~/features/trains/showTransitSheet';
import { trainFollowSupported } from '~/features/trains/trainFollowSupported';
import { getMapContext } from '~/mapModules/MapModule';
import { registerMapModule } from '~/mapModules/registry';

// What the widget and the notifications ask the app to open: the Following list, or one followed train. The extras are the ones of TrainRemoteViews.kt
const EXTRA_FOLLOW_ID = 'akylas.alpi.maps.transit.FOLLOW_ID';
const EXTRA_FOLLOW_LIST = 'akylas.alpi.maps.transit.FOLLOW_LIST';
let pending: { followId?: string } | undefined;
let mapReady = false;

async function openPending() {
    const target = pending;
    pending = undefined;
    try {
        if (target.followId) {
            await showTrainPage(target.followId);
        } else {
            await showTransitSheet({ id: 'followed' }, getMapContext().getMainPage());
        }
    } catch (error) {
        showError(error);
    }
}

/** Reads what the widget or the notification that started the app (or woke it) asked for; the sheet opens once the map is there. */
export function openFollowFromIntent(intent: android.content.Intent) {
    if (!trainFollowSupported || !intent) {
        return;
    }
    const followId = intent.getStringExtra(EXTRA_FOLLOW_ID);
    if (!followId && !intent.getBooleanExtra(EXTRA_FOLLOW_LIST, false)) {
        return;
    }
    // handled once: the same intent comes back when the activity is recreated
    intent.removeExtra(EXTRA_FOLLOW_ID);
    intent.removeExtra(EXTRA_FOLLOW_LIST);
    pending = { followId: followId || undefined };
    if (mapReady) {
        openPending();
    }
}

registerMapModule('followIntent', {
    onMapReady() {
        mapReady = true;
        // the app was started by it: the intent of the activity
        openFollowFromIntent(Application.android?.foregroundActivity?.getIntent());
        if (pending) {
            openPending();
        }
    },
    onMapDestroyed() {
        mapReady = false;
    }
});

if (trainFollowSupported) {
    // the app was running: the activity gets the new intent
    Application.android.on(AndroidApplication.activityNewIntentEvent, (args: AndroidActivityNewIntentEventData) => openFollowFromIntent(args.intent));
}
