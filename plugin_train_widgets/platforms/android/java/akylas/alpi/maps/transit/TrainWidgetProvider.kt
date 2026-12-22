package akylas.alpi.maps.transit

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.text.format.DateFormat
import android.view.View
import android.widget.RemoteViews
import java.util.Date

class TrainWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        appWidgetManager.updateAppWidget(appWidgetIds, buildViews(context))
        // a widget just added shows fresh data
        if (TrainFollowStore.hasFollows(context)) {
            TrainFollowScheduler.requestRefresh(context, TrainFollowScheduler.ACTION_ALARM)
        }
    }

    companion object {
        @JvmStatic
        fun updateAll(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, TrainWidgetProvider::class.java))
            if (ids.isNotEmpty()) {
                manager.updateAppWidget(ids, buildViews(context))
            }
        }

        private fun buildViews(context: Context): RemoteViews {
            val now = System.currentTimeMillis()
            val rows = TrainFollowStore.readRows(context).filter { now < it.expiresAtMillis }
            val views = RemoteViews(context.packageName, R.layout.train_widget)
            if (rows.isEmpty()) {
                // nothing to show: no card, only a hint, so the widget nearly disappears
                views.setInt(R.id.tf_root, "setBackgroundResource", 0)
                views.setViewVisibility(R.id.tf_header, View.GONE)
                views.setViewVisibility(R.id.tf_list, View.GONE)
                views.setViewVisibility(R.id.tf_empty, View.VISIBLE)
                views.setOnClickPendingIntent(R.id.tf_root, openAppIntent(context))
                return views
            }
            // the launcher keeps what the empty state hid: show it again
            views.setInt(R.id.tf_root, "setBackgroundResource", R.drawable.tf_widget_bg)
            views.setViewVisibility(R.id.tf_header, View.VISIBLE)
            views.setViewVisibility(R.id.tf_list, View.VISIBLE)
            views.setViewVisibility(R.id.tf_empty, View.GONE)
            val palette = Palette(context)
            val timeFormat = DateFormat.getTimeFormat(context)
            val lastFetch = rows.maxOf { it.fetchedAtMillis }
            val count = context.getString(R.string.tf_following_count, rows.size, TrainFollowStore.MAX_FOLLOWS, if (lastFetch > 0) timeFormat.format(Date(lastFetch)) else "")
            views.setTextViewText(R.id.tf_updated, if (lastFetch > 0) count else count.removeSuffix(" · "))
            // the header opens the Following list
            views.setOnClickPendingIntent(R.id.tf_header, openAppIntent(context))
            views.setOnClickPendingIntent(R.id.tf_refresh, TrainFollowScheduler.pendingIntent(context, TrainFollowScheduler.ACTION_REFRESH))
            views.removeAllViews(R.id.tf_list)
            rows.forEach { row -> views.addView(R.id.tf_list, buildRow(context, row, now, palette, timeFormat)) }
            return views
        }

        private fun buildRow(context: Context, row: TrainRow, now: Long, palette: Palette, timeFormat: java.text.DateFormat): RemoteViews {
            val views = RemoteViews(context.packageName, R.layout.train_widget_row)
            val openTrain = openAppIntent(context, row.id)
            bindTrainRow(context, views, row, now, palette, timeFormat)
            bindTrainChange(context, views, row, palette, openTrain, timeFormat)
            views.setOnClickPendingIntent(R.id.tf_row, openTrain)
            return views
        }
    }
}
