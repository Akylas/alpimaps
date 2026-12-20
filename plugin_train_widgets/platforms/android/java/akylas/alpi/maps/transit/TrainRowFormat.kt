package akylas.alpi.maps.transit

import android.content.Context
import java.util.Date

internal const val STALE_AFTER = 15 * 60 * 1000L

internal fun TrainRow.isCancelled() = status == "cancelled"

internal fun TrainRow.isArrived(now: Long) = !isCancelled() && status != "lost" && now >= timeMillis

/** the last fetch is old, and nothing else says what the train is doing */
internal fun TrainRow.isStale(now: Long) = !isArrived(now) && !isCancelled() && now - fetchedAtMillis > STALE_AFTER

/** text and background color resources of the status */
internal fun TrainRow.statusColors(now: Long): Pair<Int, Int> =
    when {
        isStale(now) -> R.color.tf_text_secondary to R.color.tf_card_alt
        status == "ok" -> R.color.tf_ok to R.color.tf_ok_bg
        status == "late" -> R.color.tf_warn to R.color.tf_warn_bg
        else -> R.color.tf_bad to R.color.tf_bad_bg
    }

internal fun TrainRow.statusLabel(context: Context, now: Long): String =
    when {
        isCancelled() -> context.getString(R.string.tf_cancelled)
        status == "lost" -> context.getString(R.string.tf_lost)
        // a trip goes on after one train: its delay is the useful word
        isArrived(now) && !isItinerary -> context.getString(R.string.tf_arrived)
        delayMinutes >= 2 -> context.getString(R.string.tf_delay, delayMinutes)
        else -> context.getString(R.string.tf_on_time)
    }

internal fun TrainRow.trackCaption(context: Context): String = context.getString(if (trackIsArrival) R.string.tf_arrive_caption else R.string.tf_track_caption)

/** The first words of the notification: what to do now (a change), else the track and the time. */
internal fun TrainRow.notificationTitle(context: Context, now: Long, timeFormat: java.text.DateFormat): String {
    val change = change
    return when {
        isCancelled() -> context.getString(R.string.tf_title_cancelled, listOfNotNull(trainName, trainNumber).joinToString(" "))
        change != null && change.status == "veryLate" -> context.getString(R.string.tf_title_change_missed, change.station)
        change != null && change.status == "late" -> context.getString(R.string.tf_title_change_risk, change.station)
        change != null && change.leaveTrackWas != null && change.leaveTrack != null -> context.getString(R.string.tf_title_track_changed, change.leaveTrack)
        change != null && change.arriveTrack != null && change.leaveTrack != null -> context.getString(R.string.tf_title_next_change, change.station)
        isArrived(now) && !isItinerary -> context.getString(R.string.tf_title_arrived, stopName)
        else -> {
            val time = timeFormat.format(Date(timeMillis))
            val delay = if (delayMinutes >= 2) " " + context.getString(R.string.tf_delay, delayMinutes) else ""
            (if (track == null) time else context.getString(R.string.tf_title_track_time, track, time)) + delay
        }
    }
}

/** how far along its trip the train is, in percent; null when there is nothing to draw */
internal fun TrainRow.progressPercent(now: Long): Int? {
    if (isCancelled() || departureMillis <= 0 || timeMillis <= departureMillis) {
        return null
    }
    return ((now - departureMillis) * 100 / (timeMillis - departureMillis)).coerceIn(0, 100).toInt()
}
