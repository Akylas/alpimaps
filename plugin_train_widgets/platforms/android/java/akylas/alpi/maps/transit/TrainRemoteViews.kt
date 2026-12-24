package akylas.alpi.maps.transit

import android.content.Context
import android.content.res.ColorStateList
import android.content.res.Configuration
import android.os.Build
import android.os.SystemClock
import android.text.SpannableString
import android.text.Spanned
import android.text.style.StrikethroughSpan
import android.view.View
import android.widget.RemoteViews
import java.util.Date

/** Colors that follow the system theme even when the widget is not redrawn (Android 14+), else the theme at draw time. */
internal class Palette(private val context: Context) {
    private val day = context.withNight(false)
    private val night = context.withNight(true)

    private fun Context.withNight(night: Boolean): Context {
        val configuration = Configuration(resources.configuration)
        val nightMode = if (night) Configuration.UI_MODE_NIGHT_YES else Configuration.UI_MODE_NIGHT_NO
        configuration.uiMode = (configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK.inv()) or nightMode
        return createConfigurationContext(configuration)
    }

    fun textColor(views: RemoteViews, viewId: Int, colorRes: Int) {
        if (Build.VERSION.SDK_INT >= 34) {
            views.setColorInt(viewId, "setTextColor", day.getColor(colorRes), night.getColor(colorRes))
        } else {
            views.setTextColor(viewId, context.getColor(colorRes))
        }
    }

    fun backgroundColor(views: RemoteViews, viewId: Int, colorRes: Int) {
        if (Build.VERSION.SDK_INT >= 34) {
            views.setColorInt(viewId, "setBackgroundColor", day.getColor(colorRes), night.getColor(colorRes))
        } else {
            views.setInt(viewId, "setBackgroundColor", context.getColor(colorRes))
        }
    }

    /** a rounded drawable keeps its shape only when tinted, which needs Android 12 */
    fun tintBackground(views: RemoteViews, viewId: Int, colorRes: Int) {
        when {
            Build.VERSION.SDK_INT >= 34 ->
                views.setColorStateList(viewId, "setBackgroundTintList", ColorStateList.valueOf(day.getColor(colorRes)), ColorStateList.valueOf(night.getColor(colorRes)))
            Build.VERSION.SDK_INT >= 31 -> views.setColorStateList(viewId, "setBackgroundTintList", ColorStateList.valueOf(context.getColor(colorRes)))
            else -> views.setInt(viewId, "setBackgroundColor", context.getColor(colorRes))
        }
    }
}

internal fun tintBackgroundColor(views: RemoteViews, viewId: Int, color: Int) {
    if (Build.VERSION.SDK_INT >= 31) {
        views.setColorStateList(viewId, "setBackgroundTintList", ColorStateList.valueOf(color))
    } else {
        views.setInt(viewId, "setBackgroundColor", color)
    }
}

internal fun readableOn(color: Int): Int {
    val red = (color shr 16) and 0xFF
    val green = (color shr 8) and 0xFF
    val blue = color and 0xFF
    return if ((0.299 * red + 0.587 * green + 0.114 * blue) / 255 > 0.6) 0xFF000000.toInt() else 0xFFFFFFFF.toInt()
}

internal fun struck(text: String) = SpannableString(text).apply { setSpan(StrikethroughSpan(), 0, length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE) }

const val EXTRA_FOLLOW_ID = "akylas.alpi.maps.transit.FOLLOW_ID"
const val EXTRA_FOLLOW_LIST = "akylas.alpi.maps.transit.FOLLOW_LIST"
// not the launcher's action: for a running app, a launcher intent only brings the task forward, and never reaches onNewIntent
const val ACTION_OPEN_FOLLOW = "akylas.alpi.maps.transit.OPEN_FOLLOW"

/** Opens the app: on the Following list (no id), or on one followed train. A request code per target, since extras do not tell two intents apart. */
internal fun openAppIntent(context: Context, followId: String? = null): android.app.PendingIntent {
    val intent = context.packageManager.getLaunchIntentForPackage(context.packageName)
    intent?.setAction(ACTION_OPEN_FOLLOW)
    if (followId == null) {
        intent?.putExtra(EXTRA_FOLLOW_LIST, true)
    } else {
        intent?.putExtra(EXTRA_FOLLOW_ID, followId)
    }
    return android.app.PendingIntent.getActivity(context, followId?.hashCode() ?: 0, intent, android.app.PendingIntent.FLAG_UPDATE_CURRENT or android.app.PendingIntent.FLAG_IMMUTABLE)
}

/** The big tile of the track: a dash on a dashed outline while it is not announced, never an empty tile. */
private fun bindTrackTile(context: Context, views: RemoteViews, row: TrainRow, palette: Palette, short: Boolean) {
    val known = row.track != null
    views.setInt(R.id.tf_track, "setBackgroundResource", if (known) R.drawable.tf_tile_bg else R.drawable.tf_tile_dashed_bg)
    views.setTextViewText(R.id.tf_track_caption, if (short && !row.trackIsArrival) context.getString(R.string.tf_track_caption_short) else row.trackCaption(context))
    views.setTextViewText(R.id.tf_track_value, row.track ?: "–")
    val ink = if (known) R.color.tf_on_accent_container else R.color.tf_text_secondary
    palette.textColor(views, R.id.tf_track_caption, ink)
    palette.textColor(views, R.id.tf_track_value, ink)
}

private fun bindTrainChips(views: RemoteViews, badgeId: Int, numberId: Int, name: String, number: String?, color: Int?, textColor: Int?) {
    views.setTextViewText(badgeId, name)
    views.setViewVisibility(numberId, if (number == null) View.GONE else View.VISIBLE)
    views.setTextViewText(numberId, number ?: "")
    if (color != null) {
        tintBackgroundColor(views, badgeId, color)
        views.setTextColor(badgeId, textColor ?: readableOn(color))
    }
}

/** The row of a followed train: the widget and the expanded notification draw it with the same ids. */
internal fun bindTrainRow(context: Context, views: RemoteViews, row: TrainRow, now: Long, palette: Palette, timeFormat: java.text.DateFormat) {
    val cancelled = row.isCancelled()
    val (textColor, backgroundColor) = row.statusColors(now)

    bindTrainChips(views, R.id.tf_badge, R.id.tf_number, row.trainName, row.trainNumber, row.trainColor, row.trainTextColor)
    views.setTextViewText(R.id.tf_stop, if (cancelled) struck(row.stopName) else row.stopName)
    views.setViewVisibility(R.id.tf_detail, if (row.detailText == null) View.GONE else View.VISIBLE)
    views.setTextViewText(R.id.tf_detail, row.detailText ?: "")
    bindCountdown(context, views, R.id.tf_subtitle, row, now, context.getString(R.string.tf_in_countdown))

    palette.backgroundColor(views, R.id.tf_strip, textColor)
    val scheduledVisible = !cancelled && row.timeMillis != row.scheduledMillis
    views.setViewVisibility(R.id.tf_scheduled, if (scheduledVisible) View.VISIBLE else View.GONE)
    if (scheduledVisible) {
        views.setTextViewText(R.id.tf_scheduled, struck(timeFormat.format(Date(row.scheduledMillis))))
    }
    views.setViewVisibility(R.id.tf_time, if (cancelled) View.GONE else View.VISIBLE)
    views.setTextViewText(R.id.tf_time, timeFormat.format(Date(row.timeMillis)))
    palette.textColor(views, R.id.tf_time, textColor)

    views.setTextViewText(R.id.tf_chip, row.statusLabel(context, now))
    palette.textColor(views, R.id.tf_chip, textColor)
    palette.tintBackground(views, R.id.tf_chip, backgroundColor)
    bindTrackTile(context, views, row, palette, short = false)
    // the seats of the train, and one tap to its ticket; never the code itself, which a lock screen would show
    val ticketKey = row.ticketLegKey
    views.setViewVisibility(R.id.tf_ticket_row, if (row.seatLine != null || ticketKey != null) View.VISIBLE else View.GONE)
    views.setTextViewText(R.id.tf_seats, row.seatLine ?: "")
    views.setViewVisibility(R.id.tf_ticket, if (ticketKey != null) View.VISIBLE else View.GONE)
    if (ticketKey != null) {
        views.setOnClickPendingIntent(R.id.tf_ticket, ticketIntent(context, ticketKey))
    }
}

/** The small row of the collapsed notification: what to do first, the countdown, the track tile. */
internal fun bindCollapsedRow(context: Context, views: RemoteViews, row: TrainRow, now: Long, palette: Palette, timeFormat: java.text.DateFormat) {
    views.setTextViewText(R.id.tf_stop, row.notificationTitle(context, now, timeFormat))
    val label = listOfNotNull(row.trainName, row.trainNumber).joinToString(" ")
    val line = context.getString(R.string.tf_notification_title, label, row.stopName) + (row.seatLine?.let { " · $it" } ?: "")
    bindCountdown(context, views, R.id.tf_subtitle, row, now, line.replace("%", "%%") + " · " + context.getString(R.string.tf_in_countdown), line)
    bindTrackTile(context, views, row, palette, short = true)
}

/** The next train and its change, for the views that include `train_change`. */
internal fun bindTrainChange(context: Context, views: RemoteViews, row: TrainRow, palette: Palette, openApp: android.app.PendingIntent, timeFormat: java.text.DateFormat) {
    val change = row.change
    if (change == null) {
        views.setViewVisibility(R.id.tf_change, View.GONE)
        return
    }
    views.setViewVisibility(R.id.tf_change, View.VISIBLE)
    val (textColor, backgroundColor) = when (change.status) {
        "ok" -> R.color.tf_ok to R.color.tf_ok_bg
        "late" -> R.color.tf_warn to R.color.tf_warn_bg
        else -> R.color.tf_bad to R.color.tf_bad_bg
    }
    views.setTextViewText(R.id.tf_change_label, context.getString(R.string.tf_change_at, change.station))
    views.setTextViewText(R.id.tf_change_pill, when {
        change.cancelled -> context.getString(R.string.tf_pill_cancelled)
        change.minutes <= 0 -> context.getString(R.string.tf_pill_missed)
        change.status == "late" -> context.getString(R.string.tf_pill_risk, change.minutes, change.scheduledMinutes)
        else -> context.getString(R.string.tf_pill_minutes, change.minutes)
    })
    palette.textColor(views, R.id.tf_change_pill, textColor)
    palette.tintBackground(views, R.id.tf_change_pill, backgroundColor)

    val lost = change.status == "veryLate"
    bindChangeTile(context, views, R.id.tf_change_arrive, R.id.tf_change_arrive_caption, R.id.tf_change_arrive_value, palette, context.getString(R.string.tf_arrive_caption) + " " + timeFormat.format(Date(change.arriveMillis)), change.arriveTrack, dimmed = false)
    val changed = change.leaveTrackWas != null && !lost
    bindChangeTile(context, views, R.id.tf_change_leave, R.id.tf_change_leave_caption, R.id.tf_change_leave_value, palette, context.getString(R.string.tf_leave_caption) + " " + timeFormat.format(Date(change.leaveMillis)), change.leaveTrack, dimmed = lost, filled = changed)
    views.setTextViewText(R.id.tf_change_badge, change.trainName)
    if (change.trainColor != null) {
        tintBackgroundColor(views, R.id.tf_change_badge, change.trainColor)
        views.setTextColor(R.id.tf_change_badge, change.trainTextColor ?: readableOn(change.trainColor))
    }
    views.setViewVisibility(R.id.tf_change_leave_was, if (changed) View.VISIBLE else View.GONE)
    if (changed) {
        views.setTextViewText(R.id.tf_change_leave_was, struck(change.leaveTrackWas ?: ""))
        palette.textColor(views, R.id.tf_change_leave_was, R.color.tf_on_accent)
    }
    views.setTextViewText(R.id.tf_change_hint, change.hint)
    views.setViewVisibility(R.id.tf_change_replan, if (change.showReplan) View.VISIBLE else View.GONE)
    views.setOnClickPendingIntent(R.id.tf_change_replan, openApp)
}

private fun bindChangeTile(context: Context, views: RemoteViews, tileId: Int, captionId: Int, valueId: Int, palette: Palette, caption: String, track: String?, dimmed: Boolean, filled: Boolean = false) {
    views.setInt(tileId, "setBackgroundResource", when {
        filled -> R.drawable.tf_tile_accent_bg
        track == null && !dimmed -> R.drawable.tf_tile_dashed_bg
        else -> R.drawable.tf_tile_soft_bg
    })
    views.setTextViewText(captionId, caption)
    views.setTextViewText(valueId, track ?: "–")
    val captionInk = if (filled) R.color.tf_on_accent else R.color.tf_text_secondary
    val valueInk = when {
        filled -> R.color.tf_on_accent
        dimmed -> R.color.tf_text_secondary
        else -> R.color.tf_text
    }
    palette.textColor(views, captionId, captionInk)
    palette.textColor(views, valueId, valueInk)
}

/** `format` has one `%1$s` for the time left: the host keeps it counting, and only while it is on screen */
private fun bindCountdown(context: Context, views: RemoteViews, viewId: Int, row: TrainRow, now: Long, format: String, otherwise: String? = null) {
    val counting = row.countdownMillis > now && !row.isCancelled()
    views.setViewVisibility(viewId, if (counting || otherwise != null) View.VISIBLE else View.GONE)
    if (counting && Build.VERSION.SDK_INT >= 24) {
        views.setChronometerCountDown(viewId, true)
        views.setChronometer(viewId, SystemClock.elapsedRealtime() + (row.countdownMillis - now), format, true)
    } else if (counting) {
        views.setTextViewText(viewId, String.format(format, "0:00"))
    } else if (otherwise != null) {
        views.setTextViewText(viewId, otherwise)
    }
}
