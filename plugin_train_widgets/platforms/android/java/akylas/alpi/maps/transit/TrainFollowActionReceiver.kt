package akylas.alpi.maps.transit

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** The remove buttons of the widget and of the notifications, and the swipe that dismisses a notification. No JS needed, so it works with the app killed. */
class TrainFollowActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getStringExtra(EXTRA_ID) ?: return
        when (intent.action) {
            ACTION_REMOVE -> TrainFollowStore.removeFollow(context, id)
            ACTION_DISMISS -> TrainFollowStore.setNotificationHidden(context, id, true)
        }
    }

    companion object {
        const val ACTION_REMOVE = "akylas.alpi.maps.transit.REMOVE"
        const val ACTION_DISMISS = "akylas.alpi.maps.transit.DISMISS"
        const val EXTRA_ID = "id"

        internal fun removeIntent(context: Context, id: String): PendingIntent {
            val intent = Intent(context, TrainFollowActionReceiver::class.java).setAction(ACTION_REMOVE).putExtra(EXTRA_ID, id)
            return PendingIntent.getBroadcast(context, id.hashCode(), intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }

        internal fun dismissIntent(context: Context, id: String): PendingIntent {
            val intent = Intent(context, TrainFollowActionReceiver::class.java).setAction(ACTION_DISMISS).putExtra(EXTRA_ID, id)
            return PendingIntent.getBroadcast(context, id.hashCode(), intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }
    }
}
